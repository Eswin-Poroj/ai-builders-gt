import "server-only"
import { getSpeakerProfiles, getTalkRecordings, type SpeakerProfile } from "@/lib/builders/data"
import { getTalks } from "@/lib/charlas/luma-feed"
import { getSpeakerPhotos } from "@/lib/charlas/speaker-photos"
import { speakerSlug, type Talk } from "@/lib/charlas/feed"
import { talkRecording } from "@/lib/charlas/pages"
import { builderPath } from "@/lib/projects/constants"

export type TalkSpeaker = {
  name: string
  photo: string | null
  headline: string | null
  /** /builders/<usuario> si tiene perfil publicado. */
  profilePath: string | null
}

export type TalkView = Talk & { recordingUrl: string; people: TalkSpeaker[] }

/** Las charlas de Luma con su grabación y la gente que las da (foto y perfil, si hay). */
export async function getTalkViews(): Promise<TalkView[]> {
  const [talks, recordings, photos, profiles] = await Promise.all([
    getTalks(),
    getTalkRecordings(),
    getSpeakerPhotos(),
    getSpeakerProfiles(),
  ])
  return talks.map((talk) => ({
    ...talk,
    recordingUrl: talkRecording(talk, recordings),
    people: talk.speakers.map((name) => person(name, photos, profiles)),
  }))
}

function person(name: string, photos: Record<string, string>, profiles: Record<string, SpeakerProfile>): TalkSpeaker {
  const key = speakerSlug(name)
  const profile = profiles[key]
  return {
    name,
    photo: photos[key] ?? profile?.avatarUrl ?? null,
    headline: profile?.headline ?? null,
    profilePath: profile ? builderPath(profile.handle) : null,
  }
}
