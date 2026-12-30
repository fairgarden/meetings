import hidden from '@fairgarden/design/utils/visually-hidden.module.css'
import type { OpenBlank } from '@fairgarden/meetings/lib/blanks'
import type { OpenInWords } from '@fairgarden/meetings/lib/in-words'
import { Locale } from '../../_locales'
import styles from './motion.module.css'

/** What stands for the line in words alone, which nobody has to hear as well. */
const LINE = /^_+\s*/

/** The pieces of one nobody has made yet: of a blank there is only its name to say. */
export const unsaid = (pieces: readonly (string | OpenBlank)[]): (string | OpenInWords)[] => pieces.map((piece) => (typeof piece === 'string' ? piece : { name: piece.name, says: piece.name }))

/** A motion as it reads, with a line to write on for each blank that nothing is in yet. */
export const MotionWords = ({ pieces }: { pieces: readonly (string | OpenInWords)[] }) => (
  <>
    {pieces.map((piece, nth) =>
      typeof piece === 'string' ? (
        piece
      ) : (
        <span key={nth}>
          <span aria-hidden>
            <span className={styles.line}>{'\u00A0'}</span> <Locale.BlankNamed what={piece.name} />
          </span>
          <span className={hidden.hidden}>{piece.says.replace(LINE, '')}</span>
        </span>
      )
    )}
  </>
)
