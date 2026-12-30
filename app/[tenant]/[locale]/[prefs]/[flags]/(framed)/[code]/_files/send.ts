import { endingOf, LARGEST_FILE, PHOTOS } from '@fairgarden/meetings/lib/file-kinds'
import { WHOSE } from '@fairgarden/meetings/lib/kept-form'

/** Why a file was not taken: what `takeUpload` answers with, and `failed` where there was no answer. */
export const REFUSALS = ['too-large', 'words', 'table', 'unknown', 'too-many', 'gone', 'not-yours', 'begun', 'over', 'signed-out', 'someone-else', 'failed'] as const
export type Refusal = (typeof REFUSALS)[number]
export const refusalIn = (said: unknown): Refusal => REFUSALS.find((one) => one === said) ?? 'failed'

const isPhoto = ({ name }: File) => PHOTOS.includes(endingOf(name))

/** Whether there is any use in sending it. */
export const isTooLarge = (file: File): boolean => file.size > LARGEST_FILE && !isPhoto(file)

/** As many pixels as anybody sees of a photo, on a screen or on paper. */
const WIDEST = 2560
/** A photo as a phone takes it can be more than goes in one request: it is made smaller first. Any other file is sent as it is. */
const fitting = async (file: File): Promise<Blob> => {
  if (file.size <= LARGEST_FILE || !isPhoto(file)) return file
  const picture = await createImageBitmap(file)
  const by = Math.min(1, WIDEST / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * by)
  canvas.height = Math.round(picture.height * by)
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return new Promise((resolve) => canvas.toBlob((smaller) => resolve(smaller ?? file), 'image/jpeg', 0.85))
}

/** Where a file goes: `to` is the address of `/files`, with what it is for. */
export interface Destination {
  to: string
  whose: string
}
export const destinationOf = (files: string, { code, item, isDocument = false }: { code: string; item: string; /** It is the one that goes with the motion, which its template asks for. */ isDocument?: boolean }): string => `${files}?${new URLSearchParams({ code, item, ...(isDocument ? { as: 'document' } : {}) })}`

/** Send one, and say why it was not taken; undefined once it is there. `onSent` is told how much of it has gone, from 0 to 100. */
export const sendFile = async (file: File, { to, whose }: Destination, onSent?: (percent: number) => void): Promise<Refusal | undefined> => {
  const content = await fitting(file).catch(() => undefined)
  if (!content) return 'unknown'
  const form = new FormData()
  form.set(WHOSE, whose)
  form.set('file', content, content === file ? file.name : file.name.replace(/\.[^.]+$/, '.jpg'))
  return new Promise((resolve) => {
    const request = new XMLHttpRequest()
    request.responseType = 'json'
    request.upload.onprogress = ({ loaded, total }) => onSent?.(Math.round((loaded / total) * 100))
    request.onload = () => resolve(request.status === 201 ? undefined : refusalIn((request.response as { error?: unknown } | null)?.error))
    request.onerror = () => resolve('failed')
    request.open('POST', to)
    request.setRequestHeader('accept', 'application/json')
    request.send(form)
  })
}
