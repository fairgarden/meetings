import styles from './letter.module.css'

/** An email as it is sent, in a frame of its own: nothing in it runs or goes anywhere. */
export const Letter = ({ title, html }: { title: string; html: string }) => <iframe className={styles.letter} title={title} sandbox="" referrerPolicy="no-referrer" srcDoc={html} />
