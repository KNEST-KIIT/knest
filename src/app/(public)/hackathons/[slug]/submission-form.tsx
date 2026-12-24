'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, ConfirmDialog, ExternalLink, Field, Input, Textarea } from '@/components/ui'
import { saveSubmissionDraft, submitProject } from '@/server/hackathons/actions'
import { safely } from '@/lib/safe-action'

type SubmissionData = {
  id?: string
  status: 'draft' | 'submitted' | 'disqualified'
  projectTitle: string
  tagline: string
  description: string
  repoUrl: string | null
  demoUrl: string | null
  videoUrl: string | null
  figmaUrl: string | null
  techStack: string[]
  selectedTracks: string[]
  submittedAt?: Date | null
}

export function HackathonSubmissionForm({
  hackathonId,
  teamId,
  initialSubmission,
  availableTracks,
  isSubmissionsOpen,
}: {
  hackathonId: string
  teamId: string
  initialSubmission: SubmissionData | null
  availableTracks: { id: string; name: string }[]
  isSubmissionsOpen: boolean
}) {
  const router = useRouter()
  const isSubmitted = initialSubmission?.status === 'submitted'
  const isDisqualified = initialSubmission?.status === 'disqualified'

  const [title, setTitle] = useState(initialSubmission?.projectTitle ?? '')
  const [tagline, setTagline] = useState(initialSubmission?.tagline ?? '')
  const [description, setDescription] = useState(initialSubmission?.description ?? '')
  const [repoUrl, setRepoUrl] = useState(initialSubmission?.repoUrl ?? '')
  const [demoUrl, setDemoUrl] = useState(initialSubmission?.demoUrl ?? '')
  const [videoUrl, setVideoUrl] = useState(initialSubmission?.videoUrl ?? '')
  const [figmaUrl, setFigmaUrl] = useState(initialSubmission?.figmaUrl ?? '')
  const [techStack, setTechStack] = useState(initialSubmission?.techStack?.join(', ') ?? '')
  const [tracks, setTracks] = useState<string[]>(initialSubmission?.selectedTracks ?? [])

  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const dirty =
    title !== (initialSubmission?.projectTitle ?? '') ||
    tagline !== (initialSubmission?.tagline ?? '') ||
    description !== (initialSubmission?.description ?? '') ||
    repoUrl !== (initialSubmission?.repoUrl ?? '') ||
    demoUrl !== (initialSubmission?.demoUrl ?? '') ||
    videoUrl !== (initialSubmission?.videoUrl ?? '') ||
    figmaUrl !== (initialSubmission?.figmaUrl ?? '') ||
    techStack !== (initialSubmission?.techStack?.join(', ') ?? '') ||
    JSON.stringify(tracks) !== JSON.stringify(initialSubmission?.selectedTracks ?? [])

  useEffect(() => {
    if (!dirty || !isSubmissionsOpen || isSubmitted || isDisqualified) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty, isSubmissionsOpen, isSubmitted, isDisqualified])

  async function handleSaveDraft() {
    if (saving || submitting) return
    setSaving(true)
    setError(null)
    setSuccess(null)

    const stackArray = techStack
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const res = await safely(() => saveSubmissionDraft(hackathonId, teamId, {
      projectTitle: title,
      tagline,
      description,
      repoUrl: repoUrl || undefined,
      demoUrl: demoUrl || undefined,
      videoUrl: videoUrl || undefined,
      figmaUrl: figmaUrl || undefined,
      techStack: stackArray,
      selectedTracks: tracks,
    }))

    setSaving(false)
    if (res.ok) {
      setSuccess('Draft saved to your team workspace.')
      router.refresh()
    } else {
      setError(res.error)
    }
  }

  // The form asks first, in the product's own dialog; the submit itself runs once the person confirms.
  function handleSubmitFinal(e: React.FormEvent) {
    e.preventDefault()
    if (saving || submitting) return
    setDialogError(null)
    setConfirming(true)
  }

  async function submitFinal() {
    if (submitting || saving) return
    setSubmitting(true)
    setError(null)
    setDialogError(null)

    // Save current values first
    const stackArray = techStack
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const saveRes = await safely(() => saveSubmissionDraft(hackathonId, teamId, {
      projectTitle: title,
      tagline,
      description,
      repoUrl: repoUrl || undefined,
      demoUrl: demoUrl || undefined,
      videoUrl: videoUrl || undefined,
      figmaUrl: figmaUrl || undefined,
      techStack: stackArray,
      selectedTracks: tracks,
    }))

    if (!saveRes.ok) {
      setSubmitting(false)
      setDialogError(saveRes.error)
      return
    }

    const res = await safely(() => submitProject(hackathonId, teamId))
    setSubmitting(false)

    if (res.ok) {
      setConfirming(false)
      setSuccess('Project submitted successfully! Good luck in the judging round!')
      router.refresh()
    } else {
      setDialogError(res.error)
    }
  }

  if (isDisqualified) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-critical)]/30 bg-[var(--color-paper-soft)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="size-[0.5rem] rounded-full bg-[var(--color-critical)]" />
          <span className="text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-critical)]">
            Submission disqualified
          </span>
        </div>
        <h3 className="mt-2 font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-bold text-[var(--color-ink)]">
          {initialSubmission?.projectTitle || 'Untitled submission'}
        </h3>
        <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
          This entry was disqualified by the organizers and can no longer be edited, resubmitted, or scored.
        </p>
      </div>
    )
  }

  if (isSubmitted) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-positive)]/30 bg-[var(--color-positive-wash)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="size-[0.5rem] rounded-full bg-[var(--color-positive)]" />
          <span className="text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-positive)]">
            Project submitted and locked for evaluation
          </span>
        </div>
        <h3 className="mt-2 font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-bold text-[var(--color-ink)]">
          {initialSubmission?.projectTitle}
        </h3>
        <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
          {initialSubmission?.tagline}
        </p>

        <div className="mt-4 flex flex-wrap gap-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          {initialSubmission?.repoUrl && (
            <ExternalLink href={initialSubmission.repoUrl} className="text-[var(--color-signal)]">
              GitHub Repository
            </ExternalLink>
          )}
          {initialSubmission?.demoUrl && (
            <ExternalLink href={initialSubmission.demoUrl} className="text-[var(--color-signal)]">
              Live Demo
            </ExternalLink>
          )}
          {initialSubmission?.videoUrl && (
            <ExternalLink href={initialSubmission.videoUrl} className="text-[var(--color-signal)]">
              Demo Video
            </ExternalLink>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
      <div className="flex items-center justify-between border-b border-[var(--color-line)]/60 pb-4">
        <div>
          <h3 className="font-[family-name:var(--font-display)] text-lg font-bold text-[var(--color-ink)]">
            Project Submission Workspace
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
            Collaboratively prepare your project details, repo links, and demo video.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={saving}
            onClick={handleSaveDraft}
            disabled={!isSubmissionsOpen}
          >
            {saving ? 'Saving…' : 'Save Draft'}
          </Button>
        </div>
      </div>

      {error && <Alert tone="error" className="mt-4">{error}</Alert>}
      {success && <Alert tone="success" className="mt-4">{success}</Alert>}

      <form onSubmit={handleSubmitFinal} className="mt-6 flex flex-col gap-5">
        <div>
          <Field label="Project Title *">
{(f) => (
<Input {...f}
            placeholder="e.g. MedVision AI"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            disabled={!isSubmissionsOpen}
          />
)}
</Field>
        </div>

        <div>
          <Field label="One-line Pitch / Tagline *">
{(f) => (
<Input {...f}
            placeholder="e.g. Autonomous diagnostics for rural clinics with offline LLMs"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            required
            disabled={!isSubmissionsOpen}
          />
)}
</Field>
        </div>

        <div>
          <Field label="Problem &amp; Solution Overview">
{(f) => (
<Textarea {...f}
            placeholder="Describe what you built, how it works, challenges overcome, and future roadmap..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            disabled={!isSubmissionsOpen}
          />
)}
</Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Field label="Source Code Repository (GitHub / GitLab) *">
{(f) => (
<Input {...f}
              placeholder="https://github.com/..."
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              required
              disabled={!isSubmissionsOpen}
            />
)}
</Field>
          </div>

          <div>
            <Field label="Live Demo / Deployed URL">
{(f) => (
<Input {...f}
              placeholder="https://my-project.vercel.app"
              value={demoUrl}
              onChange={(e) => setDemoUrl(e.target.value)}
              disabled={!isSubmissionsOpen}
            />
)}
</Field>
          </div>

          <div>
            <Field label="Video Demonstration (YouTube / Loom)">
{(f) => (
<Input {...f}
              placeholder="https://youtube.com/watch?v=..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              disabled={!isSubmissionsOpen}
            />
)}
</Field>
          </div>

          <div>
            <Field label="Design Prototype (Figma)">
{(f) => (
<Input {...f}
              placeholder="https://figma.com/file/..."
              value={figmaUrl}
              onChange={(e) => setFigmaUrl(e.target.value)}
              disabled={!isSubmissionsOpen}
            />
)}
</Field>
          </div>
        </div>

        <div>
          <Field label="Technologies Used (comma separated)">
{(f) => (
<Input {...f}
            placeholder="e.g. Next.js, PostgreSQL, TailwindCSS, PyTorch, ESP32"
            value={techStack}
            onChange={(e) => setTechStack(e.target.value)}
            disabled={!isSubmissionsOpen}
          />
)}
</Field>
        </div>

        {availableTracks.length > 0 && (
          <div>
            <span id="submission-tracks" className="text-xs font-semibold text-[var(--color-ink)] mb-1 block">
              Participating Prize Tracks &amp; Bounties
            </span>
            <div role="group" aria-labelledby="submission-tracks" className="flex flex-wrap gap-2">
              {availableTracks.map((track) => (
                <label
                  key={track.id}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-md)] border px-3 py-1.5 text-[length:var(--text-small)] cursor-pointer focus-within:outline-none focus-within:ring-2 focus-within:ring-[var(--color-signal)] focus-within:ring-offset-2 ${
                    tracks.includes(track.id)
                      ? 'border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--color-signal)] font-medium'
                      : 'border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] text-[var(--color-ink-soft)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={tracks.includes(track.id)}
                    disabled={!isSubmissionsOpen}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setTracks([...tracks, track.id])
                      } else {
                        setTracks(tracks.filter((t) => t !== track.id))
                      }
                    }}
                    className="sr-only"
                  />
                  <span>{track.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)]/60 pt-4">
          <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
            {!isSubmissionsOpen
              ? 'Submissions are currently locked.'
              : dirty
                ? 'You have unsaved changes — click Save Draft before leaving.'
                : 'Save your draft before leaving — drafts are not saved automatically.'}
          </p>

          <Button type="submit" loading={submitting} disabled={!isSubmissionsOpen} size="sm">
            {submitting ? 'Submitting…' : 'Final Submit Project'}
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirming}
        title="Submit your project for judging?"
        description="Once submitted, your project is locked and the judges can see it. You cannot edit it after this."
        confirmLabel="Submit project"
        pending={submitting}
        error={dialogError}
        onConfirm={() => void submitFinal()}
        onCancel={() => {
          if (!submitting) {
            setDialogError(null)
            setConfirming(false)
          }
        }}
      />
    </div>
  )
}
