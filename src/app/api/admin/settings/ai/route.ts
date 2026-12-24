import { handleStaffWrite } from '@/server/http/staff-write'
import { saveAiSettings } from '@/server/hackathons/ai'

/** Super admin only: turn AI review on or off, choose the model, and save or replace the provider key. The key is never returned. */
export async function POST(request: Request) {
  return handleStaffWrite(request, (body) => saveAiSettings({ enabled: body.enabled, model: body.model, apiKey: body.apiKey, clearKey: body.clearKey }))
}
