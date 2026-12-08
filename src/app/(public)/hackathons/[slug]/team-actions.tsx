'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, ConfirmDialog, Field, Input, Select, Textarea } from '@/components/ui'
import { Icon } from '@/components/ui/icon'
import {
  createTeam,
  disbandTeam,
  joinTeamByCode,
  leaveTeam,
  registerForHackathon,
  transferLeadership,
} from '@/server/hackathons/actions'
import { safely } from '@/lib/safe-action'

function FormDialog({
  open,
  title,
  description,
  pending,
  onClose,
  children,
}: {
  open: boolean
  title: string
  description?: string
  pending?: boolean
  onClose: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
    if (!open) {
      const opener = openerRef.current
      openerRef.current = null
      if (opener && opener.isConnected) opener.focus()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!pending) onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !pending) onClose()
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-0 text-[var(--color-ink)] shadow-[var(--shadow-floating)] backdrop:bg-[var(--color-ink)]/50"
    >
      {open && (
        <div className="p-4 sm:p-6">
          <h3 className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-bold text-[var(--color-ink)]">
            {title}
          </h3>
          {description && (
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{description}</p>
          )}
          <div className="mt-4">{children}</div>
        </div>
      )}
    </dialog>
  )
}

export function HackathonTeamActions({
  hackathonId,
  isRegistered,
  myTeam,
  currentUserId,
  availableTracks,
  canCreateTeam,
}: {
  hackathonId: string
  isRegistered: boolean
  myTeam: {
    id: string
    name: string
    joinCode: string
    leaderId?: string | null
    selectedTracks: string[]
    techStack: string[]
    members: { role: string; user: { id: string; name: string | null } }[]
  } | null
  currentUserId?: string | null
  availableTracks: { id: string; name: string }[]
  canCreateTeam: boolean
}) {
  const router = useRouter()
  const [modal, setModal] = useState<'create' | 'join' | 'register' | 'transfer' | 'disband' | null>(null)
  const [loading, setLoading] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [targetLeaderId, setTargetLeaderId] = useState('')

  // Registration state
  const [regLookingForTeam, setRegLookingForTeam] = useState(true)
  const [regSkills, setRegSkills] = useState('')

  // Create team state
  const [teamName, setTeamName] = useState('')
  const [teamTracks, setTeamTracks] = useState<string[]>([])
  const [teamStack, setTeamStack] = useState('')
  const [recruitmentPitch, setRecruitmentPitch] = useState('')

  // Join team state
  const [joinCode, setJoinCode] = useState('')

  const isLeader = Boolean(
    myTeam &&
      currentUserId &&
      (myTeam.leaderId === currentUserId ||
        myTeam.members.find((m) => m.user.id === currentUserId)?.role === 'leader'),
  )

  const otherMembers = myTeam?.members.filter((m) => m.user.id !== currentUserId) ?? []

  function openModal(next: 'create' | 'join' | 'register' | 'transfer' | 'disband') {
    setDialogError(null)
    setError(null)
    setModal(next)
  }

  async function handleCopyCode() {
    if (!myTeam?.joinCode) return
    try {
      await navigator.clipboard.writeText(myTeam.joinCode)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      // Fallback
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setDialogError(null)

    const skillsArray = regSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const res = await safely(() =>
      registerForHackathon(hackathonId, {
        lookingForTeam: regLookingForTeam,
        skills: skillsArray,
      }),
    )

    setLoading(false)
    if (res.ok) {
      setSuccess('You are now registered for this hackathon!')
      setModal(null)
      router.refresh()
    } else {
      setDialogError(res.error)
    }
  }

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    if (!teamName.trim()) {
      setDialogError('Enter a team name.')
      return
    }
    setLoading(true)
    setDialogError(null)

    const stackArray = teamStack
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const res = await safely(() =>
      createTeam(hackathonId, {
        name: teamName.trim(),
        selectedTracks: teamTracks,
        techStack: stackArray,
        recruitmentPitch,
      }),
    )

    setLoading(false)
    if (res.ok) {
      setSuccess('Team created successfully!')
      setModal(null)
      router.refresh()
    } else {
      setDialogError(res.error)
    }
  }

  async function handleJoinTeam(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    if (!joinCode.trim()) {
      setDialogError('Enter a 6-character join code.')
      return
    }
    setLoading(true)
    setDialogError(null)

    const res = await safely(() => joinTeamByCode(hackathonId, joinCode.trim()))

    setLoading(false)
    if (res.ok) {
      setSuccess('Joined team successfully!')
      setModal(null)
      router.refresh()
    } else {
      setDialogError(res.error)
    }
  }

  async function handleLeaveTeam() {
    if (loading) return
    setLoading(true)
    setDialogError(null)

    const res = await safely(() => leaveTeam(hackathonId))
    setLoading(false)
    if (res.ok) {
      setConfirmLeave(false)
      setSuccess('Left team.')
      router.refresh()
    } else {
      setDialogError(res.error)
    }
  }

  async function handleDisbandTeam() {
    if (loading) return
    setLoading(true)
    setDialogError(null)

    const res = await safely(() => disbandTeam(hackathonId))
    setLoading(false)
    if (res.ok) {
      setModal(null)
      setSuccess('Team disbanded successfully.')
      router.refresh()
    } else {
      setDialogError(res.error)
    }
  }

  async function handleTransferLeadership(e: React.FormEvent) {
    e.preventDefault()
    if (loading || !targetLeaderId) return
    setLoading(true)
    setDialogError(null)

    const res = await safely(() => transferLeadership(hackathonId, targetLeaderId))
    setLoading(false)
    if (res.ok) {
      setSuccess('Leadership transferred successfully.')
      setModal(null)
      router.refresh()
    } else {
      setDialogError(res.error)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">{success}</Alert>}

      {/* Action Buttons Bar when not in a team */}
      {!myTeam && (
        <div className="flex flex-wrap items-center gap-3">
          {!isRegistered ? (
            <Button onClick={() => openModal('register')} size="sm">
              Register for Hackathon
            </Button>
          ) : canCreateTeam ? (
            <>
              <Button onClick={() => openModal('create')} size="sm">
                Create a Team
              </Button>
              <Button onClick={() => openModal('join')} variant="secondary" size="sm">
                Join with a team code
              </Button>
            </>
          ) : null}
        </div>
      )}

      {/* Institutional Squad Card when member is in a team */}
      {myTeam && (
        <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 sm:p-5 shadow-[var(--shadow-raised)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex size-[2.5rem] shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-signal-wash)]">
                <Icon name="users" className="size-[1.25rem] text-[var(--color-signal)]" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
                    {myTeam.name}
                  </span>
                  <span className="rounded-full bg-[var(--color-positive-wash)] px-2.5 py-0.5 text-[length:var(--text-micro)] font-bold text-[var(--color-positive)]">
                    {myTeam.members.length} {myTeam.members.length === 1 ? 'member' : 'members'}
                  </span>
                  {isLeader && (
                    <span className="rounded-full bg-[var(--color-signal-wash)] px-2.5 py-0.5 text-[length:var(--text-micro)] font-bold text-[var(--color-signal)]">
                      Team Captain
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                  Share your squad join code with peers to invite them to this sprint.
                </p>
              </div>
            </div>

            {/* Join Code Badge with 1-click Copy */}
            <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-1.5 pl-3">
              <span className="text-[length:var(--text-micro)] font-medium text-[var(--color-ink-muted)]">
                Invite Code:
              </span>
              <span className="font-mono text-[length:var(--text-small)] font-bold tracking-wider text-[var(--color-ink)]">
                {myTeam.joinCode}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex min-h-[2.75rem] items-center rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 text-[length:var(--text-micro)] font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper-soft)]"
                aria-label={`Copy join code ${myTeam.joinCode}`}
              >
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
              <span role="status" className="sr-only">
                {copiedCode ? 'Join code copied' : ''}
              </span>
            </div>
          </div>

          {/* Squad Members Roster & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Roster:
              </span>
              {myTeam.members.map((m) => (
                <span
                  key={m.user.id}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] px-2.5 py-1 text-[length:var(--text-small)] text-[var(--color-ink)]"
                >
                  <span>{m.user.name || 'Member'}</span>
                  {m.role === 'leader' && (
                    <span className="rounded bg-[var(--color-signal)] px-1.5 py-0.5 text-[length:var(--text-micro)] font-bold text-white">
                      Captain
                    </span>
                  )}
                  {m.user.id === currentUserId && (
                    <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">(You)</span>
                  )}
                </span>
              ))}
            </div>

            {/* Squad Management Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {isLeader ? (
                <>
                  {otherMembers.length > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setTargetLeaderId(otherMembers[0]?.user.id ?? '')
                        openModal('transfer')
                      }}
                      disabled={loading}
                    >
                      Delegate Captain
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => openModal('disband')}
                    disabled={loading}
                  >
                    Disband Squad
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setDialogError(null)
                    setConfirmLeave(true)
                  }}
                  disabled={loading}
                >
                  Leave Squad
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Register Dialog */}
      <FormDialog
        open={modal === 'register'}
        title="Register for Hackathon"
        description="One-click RSVP using your KNEST verified profile."
        pending={loading}
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleRegister} noValidate className="flex flex-col gap-4">
          <Field label="Skills / Expertise (comma separated)" optional>
            {(f) => (
              <Input
                {...f}
                placeholder="e.g. Next.js, Rust, IoT, Product Design"
                value={regSkills}
                onChange={(e) => setRegSkills(e.target.value)}
              />
            )}
          </Field>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[length:var(--text-small)] text-[var(--color-ink)]">
            <input
              type="checkbox"
              checked={regLookingForTeam}
              onChange={(e) => setRegLookingForTeam(e.target.checked)}
              className="size-[1.125rem] accent-[var(--color-signal)]"
            />
            <span>List me on the Team Directory (looking for teammates)</span>
          </label>

          {dialogError && <Alert tone="error">{dialogError}</Alert>}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setModal(null)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={loading}>
              {loading ? 'Confirming…' : 'Complete RSVP'}
            </Button>
          </div>
        </form>
      </FormDialog>

      {/* Create Team Dialog */}
      <FormDialog
        open={modal === 'create'}
        title="Create Your Hackathon Team"
        description="You will become the Team Leader. You can invite members using a unique 6-character code."
        pending={loading}
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleCreateTeam} noValidate className="flex flex-col gap-4">
          <Field label="Team Name *">
            {(f) => (
              <Input
                {...f}
                placeholder="e.g. NeuralVoyagers"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                required
              />
            )}
          </Field>

          <Field label="Tech Stack (comma separated)" optional>
            {(f) => (
              <Input
                {...f}
                placeholder="e.g. Python, PyTorch, React, WebSockets"
                value={teamStack}
                onChange={(e) => setTeamStack(e.target.value)}
              />
            )}
          </Field>

          {availableTracks.length > 0 && (
            <div>
              <span id="team-tracks" className="mb-1.5 block text-[length:var(--text-small)] font-medium text-[var(--color-ink)]">
                Target Tracks
              </span>
              <div role="group" aria-labelledby="team-tracks" className="flex flex-wrap gap-2">
                {availableTracks.map((track) => (
                  <label
                    key={track.id}
                    className={`inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] border px-3 py-1.5 text-[length:var(--text-small)] focus-within:outline-none focus-within:ring-2 focus-within:ring-[var(--color-signal)] focus-within:ring-offset-2 ${
                      teamTracks.includes(track.id)
                        ? 'border-[var(--color-signal)] bg-[var(--color-signal-wash)] font-medium text-[var(--color-signal)]'
                        : 'border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] text-[var(--color-ink-soft)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={teamTracks.includes(track.id)}
                      onChange={(e) => {
                        if (e.target.checked) setTeamTracks([...teamTracks, track.id])
                        else setTeamTracks(teamTracks.filter((t) => t !== track.id))
                      }}
                      className="sr-only"
                    />
                    <span>{track.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <Field label="Recruitment Pitch (What roles are you looking for?)" optional>
            {(f) => (
              <Textarea
                {...f}
                placeholder="Looking for a frontend designer or hardware builder…"
                value={recruitmentPitch}
                onChange={(e) => setRecruitmentPitch(e.target.value)}
                rows={2}
              />
            )}
          </Field>

          {dialogError && <Alert tone="error">{dialogError}</Alert>}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setModal(null)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={loading}>
              {loading ? 'Creating…' : 'Create Team & Generate Join Code'}
            </Button>
          </div>
        </form>
      </FormDialog>

      {/* Join Team Dialog */}
      <FormDialog
        open={modal === 'join'}
        title="Join Team with Join Code"
        description="Enter the 6-character code provided by your team leader."
        pending={loading}
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleJoinTeam} noValidate className="flex flex-col gap-4">
          <Field label="Join Code">
            {(f) => (
              <Input
                {...f}
                placeholder="e.g. 7X8K2M"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                required
                maxLength={6}
                className="font-mono text-base uppercase tracking-widest"
              />
            )}
          </Field>

          {dialogError && <Alert tone="error">{dialogError}</Alert>}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setModal(null)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={loading}>
              {loading ? 'Joining…' : 'Join Team'}
            </Button>
          </div>
        </form>
      </FormDialog>

      {/* Transfer Leadership Dialog */}
      <FormDialog
        open={modal === 'transfer'}
        title="Delegate Squad Captain Role"
        description="Select an active squad member to become the new Team Captain. You will remain on the team as a member."
        pending={loading}
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleTransferLeadership} noValidate className="flex flex-col gap-4">
          <Field label="Select New Captain">
            {(f) => (
              <Select
                {...f}
                value={targetLeaderId}
                onChange={(e) => setTargetLeaderId(e.target.value)}
                required
              >
                {otherMembers.map((m) => (
                  <option key={m.user.id} value={m.user.id}>
                    {m.user.name || 'Team member'}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          {dialogError && <Alert tone="error">{dialogError}</Alert>}

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setModal(null)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={loading} disabled={!targetLeaderId}>
              {loading ? 'Transferring…' : 'Confirm Transfer'}
            </Button>
          </div>
        </form>
      </FormDialog>

      <ConfirmDialog
        open={modal === 'disband'}
        title={`Disband squad "${myTeam?.name ?? ''}"?`}
        description="This action cannot be undone. Any draft project submission will be deleted, and all members will be released to join other teams or register a new squad."
        confirmLabel="Confirm Disband"
        tone="danger"
        pending={loading}
        error={dialogError}
        onConfirm={() => void handleDisbandTeam()}
        onCancel={() => {
          if (!loading) {
            setDialogError(null)
            setModal(null)
          }
        }}
      />

      <ConfirmDialog
        open={confirmLeave}
        title="Leave this team?"
        description="You will be taken off this team and its project submission."
        confirmLabel="Leave team"
        tone="danger"
        pending={loading}
        error={dialogError}
        onConfirm={() => void handleLeaveTeam()}
        onCancel={() => {
          if (!loading) {
            setDialogError(null)
            setConfirmLeave(false)
          }
        }}
      />
    </div>
  )
}
