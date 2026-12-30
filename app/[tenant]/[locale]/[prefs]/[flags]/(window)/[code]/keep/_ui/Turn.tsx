import type from '@fairgarden/design/utils/type.module.css'
import { pagesOf, turnedTo } from '@fairgarden/meetings/lib/live/screen-pages'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Press } from '../../../_live/Keeping'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import type { Kept } from './kept'

/** Turn what is on the screen by a page, or by a photo. */
export function Turn({ kept }: { kept: Kept }) {
  const up = kept.screen.up
  if (!up) return null
  const { page, pages } = pagesOf(up)
  const { photos, photo } = up
  const isLongChange = turnedTo(up, 0) > 0
  return (
    <>
      {page === null ? (
        <Stack tight>
          <p className={type.typeBodyUi}>
            <Locale.WordsElsewhere />
          </p>
          <Stack row>
            <Press does="page" about={{ page: turnedTo(up, 0) }}>
              <Locale.ShowWords />
            </Press>
          </Stack>
        </Stack>
      ) : pages > 1 || isLongChange ? (
        <Stack row>
          <Press does="page" about={{ page: turnedTo(up, page - 1) }} disabled={page === 0}>
            <Locale.PageBefore />
          </Press>
          <span className={type.typeBodyUi}>
            <LocaleLive.PageOf page={page + 1} pages={pages} />
          </span>
          <Press does="page" about={{ page: turnedTo(up, page + 1) }} disabled={page === pages - 1}>
            <Locale.PageAfter />
          </Press>
          {isLongChange ? (
            <Press does="page" about={{ page: turnedTo(up, null) }}>
              <Locale.HideWords />
            </Press>
          ) : null}
        </Stack>
      ) : null}
      {photos.length > 1 ? (
        <Stack tight>
          <p className={type.typeBodyUi}>{photo === null ? <Locale.PhotosTurning /> : <Locale.PhotoAt at={photo + 1} all={photos.length} />}</p>
          <Stack row>
            <Press does="photo" about={{ photo: ((photo ?? 0) + photos.length - 1) % photos.length }}>
              <Locale.PhotoBefore />
            </Press>
            <Press does="photo" about={{ photo: photo === null ? 0 : (photo + 1) % photos.length }}>
              <Locale.PhotoAfter />
            </Press>
            {photo === null ? null : (
              <Press does="photo">
                <Locale.PhotosTurn />
              </Press>
            )}
          </Stack>
        </Stack>
      ) : null}
    </>
  )
}
