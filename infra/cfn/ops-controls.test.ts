import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

/**
 * Operations controls added after the 2026-12-04 war room and the 2026-12-05 AWS audit (O-03, A-05, A-06, A-09, A-10,
 * S-02, S-04). Each is optional or additive: nothing here changes a live resource until the owner applies a stack.
 */

const FUNCTIONS = ['Ref', 'GetAtt', 'Sub', 'If', 'Equals', 'Not', 'And', 'Or', 'Join', 'Select', 'Split', 'FindInMap', 'Condition']
const customTags = FUNCTIONS.flatMap((fn) => [
  { tag: '!' + fn, resolve: (str: string) => ({ [fn]: str }) },
  { tag: '!' + fn, collection: 'seq' as const, resolve: (seq: { toJSON: () => unknown }) => ({ [fn]: seq.toJSON() }) },
])
type Resource = { Type: string; Condition?: string; DeletionPolicy?: string; Properties?: Record<string, any> } // eslint-disable-line @typescript-eslint/no-explicit-any
type Template = {
  Parameters?: Record<string, { Type: string; Default?: unknown; AllowedValues?: unknown[] }>
  Conditions?: Record<string, unknown>
  Resources: Record<string, Resource>
  Outputs?: Record<string, unknown>
}
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const load = (name: string): Template => parse(read(`./${name}.yaml`), { customTags }) as Template

describe('A-06: request logging is available and off by default', () => {
  it('WAF logging is a switch that defaults to off, writes to an aws-waf-logs group and redacts credentials', () => {
    const t = load('waf')
    expect(t.Parameters!.EnableLogging!.Default).toBe('false')
    for (const id of ['WafLogGroup', 'WafLogDeliveryPolicy', 'WebAclLogging']) expect(t.Resources[id]!.Condition, id).toBe('LoggingOn')
    expect(JSON.stringify(t.Resources.WafLogGroup!.Properties!.LogGroupName)).toContain('aws-waf-logs-')
    const redacted = JSON.stringify(t.Resources.WebAclLogging!.Properties!.RedactedFields).toLowerCase()
    expect(redacted).toContain('authorization')
    expect(redacted).toContain('cookie')
    // S-1 rendering forbids Retain in waf.yaml: export the group before deleting the stack.
    expect(t.Resources.WafLogGroup!.DeletionPolicy).toBeUndefined() // edge and waf render unchanged for S-1, so they carry no Retain
    expect(t.Parameters!.LogRetentionDays!.AllowedValues).not.toContain(0)
  })

  it('load balancer access logs default off, go to a private encrypted bucket with expiry', () => {
    const t = load('origin')
    expect(t.Parameters!.EnableAccessLogs!.Default).toBe('false')
    const bucket = t.Resources.AccessLogBucket!
    expect(bucket.Condition).toBe('AccessLogsOn')
    expect(JSON.stringify(bucket.Properties)).toContain('"BlockPublicPolicy":true')
    expect(JSON.stringify(bucket.Properties)).toContain('AES256')
    expect(JSON.stringify(bucket.Properties)).toContain('ExpirationInDays')
    expect(JSON.stringify(t.Resources.AccessLogBucketPolicy!.Properties)).toContain('aws:SecureTransport')
    expect(JSON.stringify(t.Resources.LoadBalancer!.Properties)).toContain('access_logs.s3.enabled')
  })

  it('CloudFront standard logs default off, exclude cookies and need no other change to the distribution', () => {
    const t = load('edge')
    expect(t.Parameters!.EnableAccessLogs!.Default).toBe('false')
    expect(t.Resources.AccessLogBucket!.Condition).toBe('AccessLogsOn')
    const config = JSON.stringify(t.Resources.Distribution!.Properties)
    expect(config).toContain('"IncludeCookies":false')
    expect(config).toContain('AccessLogsOn')
  })
})

describe('S-04: the web ACL is attached to the distribution, not optional', () => {
  const t = load('edge')
  it('requires a CLOUDFRONT-scope web ACL ARN with no default, and attaches it', () => {
    expect(t.Parameters!.WebAclArn!.Default).toBeUndefined()
    expect(JSON.stringify(t.Resources.Distribution!.Properties!.DistributionConfig.WebACLId)).toBe(JSON.stringify({ Ref: 'WebAclArn' }))
  })
})

describe('O-03: a customer-view uptime check that alerts a person', () => {
  const t = load('uptime')
  it('probes the public hostname over HTTPS with SNI, matching the response body', () => {
    const config = t.Resources.SiteHealthCheck!.Properties!.HealthCheckConfig
    expect(config.Port).toBe(443)
    expect(config.EnableSNI).toBe(true)
    expect(JSON.stringify(config.Type)).toContain('HTTPS_STR_MATCH')
    expect(config.FullyQualifiedDomainName).toEqual({ Ref: 'Hostname' })
    expect(t.Parameters!.ProbePath!.Default).toBe('/api/health')
  })

  it('alarms when the check fails, treats missing data as breaching, and notifies the stack topic on alarm and recovery', () => {
    const alarm = t.Resources.SiteDownAlarm!.Properties!
    expect(alarm.Namespace).toBe('AWS/Route53')
    expect(alarm.MetricName).toBe('HealthCheckStatus')
    expect(alarm.ComparisonOperator).toBe('LessThanThreshold')
    expect(alarm.TreatMissingData).toBe('breaching')
    expect(alarm.AlarmActions).toEqual([{ Ref: 'AlertTopic' }])
    expect(alarm.OKActions).toEqual([{ Ref: 'AlertTopic' }])
  })

  it('watches the CloudFront 5xx rate when a distribution id is given', () => {
    const alarm = t.Resources.CloudFrontErrorsAlarm!
    expect(alarm.Condition).toBe('HasDistribution')
    expect(alarm.Properties!.Namespace).toBe('AWS/CloudFront')
    expect(alarm.Properties!.MetricName).toBe('5xxErrorRate')
    expect(JSON.stringify(alarm.Properties!.Dimensions)).toContain('Global')
  })

  it('owns its SNS topic (alarms and topics must share a region) and lets only CloudWatch in this account publish', () => {
    expect(t.Resources.AlertTopic!.Type).toBe('AWS::SNS::Topic')
    const policy = JSON.stringify(t.Resources.AlertTopicPolicy!.Properties)
    expect(policy).toContain('cloudwatch.amazonaws.com')
    expect(policy).toContain('AWS:SourceAccount')
    expect(read('./uptime.yaml')).toContain('us-east-1')
  })

  it('subscribes two people when given two addresses', () => {
    expect(t.Resources.AlertSubscription!.Condition).toBe('HasAlertEmail')
    expect(t.Resources.SecondAlertSubscription!.Condition).toBe('HasSecondAlertEmail')
  })
})

describe('A-09: SES configuration set and DMARC report address', () => {
  it('creates a configuration set that reports bounces and complaints to CloudWatch', () => {
    const t = load('ses')
    expect(t.Resources.ConfigurationSet!.Type).toBe('AWS::SES::ConfigurationSet')
    const events = JSON.stringify(t.Resources.ConfigurationSetEvents!.Properties)
    for (const type of ['BOUNCE', 'COMPLAINT', 'REJECT']) expect(events).toContain(type)
    expect(events).toContain('CloudWatchDestination')
    expect(t.Parameters!.ConfigurationSetName!.Default).toBe('knest-production')
  })

  it('the DMARC report address is a parameter whose default is the address the live record carries', () => {
    const t = load('dns')
    expect(t.Parameters!.DmarcReportAddress!.Default).toBe('dmarc_rua@onsecureserver.net')
    for (const id of ['Dmarc', 'InDmarc']) expect(JSON.stringify(t.Resources[id]!.Properties)).toContain('${DmarcReportAddress}')
  })
})

describe('A-10: CAA records are optional and default off', () => {
  const t = load('dns')
  it('publishes nothing unless EnableCaa is true, and only names Amazon plus one extra issuer', () => {
    expect(t.Parameters!.EnableCaa!.Default).toBe('false')
    for (const id of ['ComCaa', 'InCaa']) {
      const r = t.Resources[id]!
      expect(r.Condition).toBe('HasCaa')
      expect(r.Properties!.Type).toBe('CAA')
      const text = JSON.stringify(r.Properties)
      expect(text).toContain('amazon.com')
      expect(text).toContain('issuewild')
    }
  })
})

describe('A-05: origin.yaml carries every fix the live stack is missing', () => {
  const t = load('origin')
  it('has the 10 second health check, the second slot, the two extra alarms and load balancer deletion protection', () => {
    expect(t.Resources.TargetGroup!.Properties!.HealthCheckIntervalSeconds).toBe(10)
    expect(t.Parameters!.AppAltPort!.Default).toBe(3001)
    for (const id of ['OriginToAppAlt', 'AppFromOriginAlt', 'TargetErrorsAlarm', 'TargetSlowAlarm', 'HealthyTargetsAlarm']) expect(t.Resources[id], id).toBeDefined()
    expect(JSON.stringify(t.Resources.LoadBalancer!.Properties)).toContain('deletion_protection.enabled')
    expect(read('./origin.yaml')).toContain('Fix applied in the template')
  })
})

describe('S-02: the operator policy keeps the root-shell document in its own statement', () => {
  const policy = JSON.parse(readFileSync(new URL('../iam/operator-policy.json', import.meta.url), 'utf8')) as { Statement: Record<string, any>[] } // eslint-disable-line @typescript-eslint/no-explicit-any
  const sending = policy.Statement.filter((s) => [s.Action].flat().includes('ssm:SendCommand'))

  it('no single statement grants both the deploy document and the shell document', () => {
    for (const s of sending) {
      const resources = [s.Resource].flat().join(' ')
      expect(resources.includes('knest-production-deploy') && resources.includes('AWS-RunShellScript'), s.Sid).toBe(false)
    }
  })

  it('the shell document is a separately named statement so it can be deleted once smoke tests and drills have their own documents', () => {
    const shell = sending.filter((s) => [s.Resource].flat().some((r: string) => r.includes('AWS-RunShellScript')))
    expect(shell).toHaveLength(1)
    expect(shell[0]!.Sid).toMatch(/DeleteWhenReplaced/)
  })

  it('instances are reachable only when tagged as the production target, with an exact match', () => {
    const instances = sending.filter((s) => [s.Resource].flat().some((r: string) => r.includes(':instance/')))
    expect(instances).toHaveLength(1)
    expect(instances[0]!.Condition.StringEquals['ssm:resourceTag/knest-deploy-target']).toBe('production')
    expect(JSON.stringify(policy)).not.toContain('StringEqualsIfExists')
  })
})

describe('2026-12-06 deep audit: drift hazards and diffs', () => {
  const text = read('./app.yaml')
  it('a production update cannot silently revert SiteUrl to the cloudfront.net name or drop the alert recipient', () => {
    const t = parse(text, { customTags }) as { Rules: Record<string, { RuleCondition: unknown; Assertions: { Assert: unknown }[] }> }
    expect(JSON.stringify(t.Rules.ProductionSiteUrlIsTheRealDomain)).toContain('.cloudfront.net')
    expect(JSON.stringify(t.Rules.ProductionHasAnAlertRecipient)).toContain('AlertEmail')
    expect(JSON.stringify(t.Rules.ProductionHasAnAlertRecipient!.RuleCondition)).toContain('production')
  })
  it('keeps eight images in ECR and an RDS memory alarm at 100 MB', () => {
    expect(read('./ci.yaml')).toContain('"countNumber":8')
    const t = load('app')
    expect(t.Resources.DbMemoryAlarm!.Properties!.MetricName).toBe('FreeableMemory')
    expect(t.Resources.DbMemoryAlarm!.Properties!.Threshold).toBe(104857600)
  })
})
