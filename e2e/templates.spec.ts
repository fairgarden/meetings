import { expect, test, type Page } from '@playwright/test'
import { begun, BENCHES, goTo, heading, press } from './held'
import { add, as, button, fits, inDays, isSaved, isTaken, pdf, PHONE, RUN, schedule, sectionOf, title } from './steps'

/**
 * Motions that are made from a template, with blanks to fill in, and the
 * templates themselves. They run one after the other, as every file does here:
 * all of them have the one list.
 */

const LEND = `Lend something ${RUN}`
/** The two that come with the site for the people on a committee. */
const PEOPLE = ['Add somebody to a committee', 'Somebody leaves a committee']
const main = (page: Page) => page.getByRole('main')
/** A blank with what else there is to say of it. */
const blank = (page: Page, name: string) => page.getByRole('group', { name, exact: true }).first()
/** The box itself, which has the same name. */
const box = (page: Page, name: string) => page.getByLabel(name, { exact: true }).and(page.locator('input:visible'))
const unknown = (page: Page, name: string) => blank(page, name).getByRole('checkbox')
/** The whole motion, as the form has it so far. */
const reads = (page: Page) => page.getByText('It will read:').locator('xpath=following-sibling::p')
/** The motion as somebody hears it: the line itself is only to look at, and there is a pause after what is said in its place. */
const heard = async (page: Page) => /"(.*)"/.exec(await page.getByRole('heading', { level: 2, name: /moves that/ }).ariaSnapshot())?.[1].replaceAll(/\) (?=[.,])/g, ')')
const pathOf = (page: Page) => new URL(page.url()).pathname

test('a motion is made from what it is for, and what nobody knows yet is filled in later', async ({ browser }) => {
  test.slow()
  const [ben, dan, finn] = await Promise.all(['ben', 'dan', 'finn'].map((who) => as(browser, who)))
  const code = await schedule(ben, { name: `Hoses ${RUN}` })
  await dan.goto(`/${code}/add`)
  await title(dan, 'Add to the agenda')
  await expect(main(dan).getByRole('link', { name: /^(Buy something|Take on a project|Hold an event|Something else)$/ })).toHaveText(['Buy something', 'Take on a project', 'Hold an event', 'Something else'])
  await expect(main(dan).getByText('Move that the organization hold')).toBeVisible()

  await dan.getByRole('link', { name: 'Buy something' }).click()
  await title(dan, 'Buy something')
  await button(dan, 'Add to the Agenda').click()
  for (const says of ["Say how much, or that you don’t know yet.", 'Fill this in.', 'Say in a few words what it is about.']) await expect(dan.getByText(says)).toBeVisible()
  await box(dan, 'How much').fill('0')
  await box(dan, 'What').fill('two hoses')
  await dan.getByLabel('What is it about?').fill('New hoses')
  await button(dan, 'Add to the Agenda').click()
  // Nothing is to be decided about buying something for nothing.
  await expect(dan.getByText('Say how much.', { exact: true })).toBeVisible()

  // The sentence goes along with what is typed, and so does what the documents say of it.
  await box(dan, 'How much').fill('40')
  await expect(reads(dan)).toHaveText('Dan W. moves that the organization allocate $40 to the purchase of two hoses.')
  await expect(dan.getByText('If it is in the budget, the treasurer can approve $40.')).toBeVisible()
  await expect(dan.getByText('You can still make the motion.')).toBeVisible()
  await unknown(dan, 'How much').check()
  await expect(box(dan, 'How much')).toHaveCount(0)
  // What it is about is still said over it.
  await expect(blank(dan, 'How much').getByText('How much', { exact: true })).toBeVisible()
  await expect(dan.getByText('can approve $40')).toHaveCount(0)
  await expect(blank(dan, 'How much').getByRole('radio', { name: 'The group fills it in at the meeting' })).toBeChecked()
  await button(dan, 'Add to the Agenda').click()

  await title(dan, 'New hoses')
  await expect.poll(() => heard(dan)).toBe('Dan W. moves that the organization allocate (how much: to be filled in at the meeting) to the purchase of two hoses.')
  await expect(dan.getByText('To be filled in at the meeting: how much.')).toBeVisible()
  const item = pathOf(dan)

  // On the agenda, on paper, and in the email it is a blank as well, for everybody; only its mover or a keeper fills it in.
  await finn.goto(`/${code}`)
  await expect(finn.getByText('To be filled in at the meeting: how much.')).toBeVisible()
  await finn.goto(item)
  await expect(button(finn, 'Fill It In')).toHaveCount(0)
  await finn.goto(`/${code}/print`)
  await expect(finn.getByText('To be filled in at the meeting: how much.')).toBeVisible()
  await ben.goto(`/${code}/notice`)
  // The meeting's documents don't ask for its words in the notice: nothing is missing there.
  await expect(ben.getByText('still has a blank')).toHaveCount(0)

  await button(dan, 'Fill It In').click()
  await expect(dan.getByText('Say how much.', { exact: true })).toBeVisible()
  await box(dan, 'How much').fill('38.50')
  await button(dan, 'Fill It In').click()
  await expect.poll(() => heard(dan)).toBe('Dan W. moves that the organization allocate $38.50 to the purchase of two hoses.')
  await expect(button(dan, 'Fill It In')).toHaveCount(0)
  await finn.goto(`/${code}`)
  await expect(finn.getByText('Dan W. moves that the organization allocate $38.50 to the purchase of two hoses.')).toBeVisible()
  await expect(finn.getByText('To be filled in')).toHaveCount(0)
})

test('a project has its document and its budget, and either can wait by itself', async ({ browser }) => {
  test.slow()
  const [ben, eva] = await Promise.all([as(browser, 'ben'), as(browser, 'eva')])
  const code = await schedule(ben, { name: `Frames ${RUN}` })
  await eva.goto(`/${code}/add/project`)
  await expect(eva.getByText('What its document has to say:')).toBeVisible()
  await box(eva, 'Name').fill('Cold frame')
  await box(eva, 'How much').fill('0')
  await expect(reads(eva)).toHaveText('Eva S. moves that the organization take on the project “Cold frame”, at no cost, as its document has it.')
  await eva.getByLabel('What is it about?').fill('A cold frame')
  await button(eva, 'Add to the Agenda').click()
  await expect(eva.getByText("Add it, or say that there isn’t one yet.")).toBeVisible()
  const picked = blank(eva, 'The project document').locator('input[type=file]')
  // Not everybody can open what an office suite writes.
  await picked.setInputFiles({ name: 'frame.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK') })
  await expect(eva.getByText('frame.docx', { exact: true })).toBeVisible()
  await button(eva, 'Add to the Agenda').click()
  await title(eva, 'Take on a project')
  await picked.setInputFiles(pdf('frame'))
  await button(eva, 'Add to the Agenda').click()
  await title(eva, 'A cold frame')
  await expect(eva.getByRole('link', { name: 'The project document: frame.pdf' })).toBeVisible()
  await expect(eva.getByText('Add the project document')).toHaveCount(0)

  // Both can be a committee's to find out, which is only a suggestion, and one sentence.
  await eva.goto(`/${code}/add/project`)
  await box(eva, 'Name').fill('Rain barrels')
  await eva.getByLabel('What is it about?').fill('Rain barrels')
  await unknown(eva, 'How much').check()
  await blank(eva, 'How much').getByRole('radio', { name: 'Have a committee work it out' }).check()
  await blank(eva, 'How much').getByRole('radio', { name: 'Tool Committee' }).check()
  await unknown(eva, 'The project document').check()
  await expect(blank(eva, 'The project document').getByText('The project document', { exact: true })).toBeVisible()
  await expect(blank(eva, 'The project document').getByRole('radio', { name: 'Have a committee write it' })).toBeChecked()
  await blank(eva, 'The project document').getByRole('radio', { name: 'Tool Committee' }).check()
  await button(eva, 'Add to the Agenda').click()
  await title(eva, 'Rain barrels')
  await expect(eva.getByText('Eva S. suggests that the Tool Committee works out how much, and writes the project document.')).toBeVisible()
  await expect.poll(() => heard(eva)).toBe('Eva S. moves that the organization take on the project “Rain barrels”, with an overall budget of (how much), as its document has it.')
  // The document can still come, by itself.
  await eva.locator('form', { hasText: 'Add the project document' }).locator('input[type=file]').setInputFiles(pdf('barrels'))
  await expect(eva.getByRole('link', { name: 'The project document: barrels.pdf' })).toBeVisible()
  await expect(eva.getByText('Eva S. suggests that the Tool Committee works out how much.')).toBeVisible()
})

test('an event has a day after the meeting, and a special meeting is told of a blank before its notice goes', async ({ browser }) => {
  test.slow()
  const ben = await as(browser, 'ben')
  const code = await schedule(ben, { name: `Spring ${RUN}`, purpose: 'To plan the spring.' })
  await ben.goto(`/${code}/add/event`)
  await box(ben, 'What').fill('a seed swap')
  await ben.getByLabel('What is it about?').fill('Seed swap')
  await ben.getByLabel('Whose motion is it?').fill('Finn L.')
  await box(ben, 'The date').fill(inDays(2))
  await button(ben, 'Add to the Agenda').click()
  await expect(ben.getByText('That is before the meeting. Pick a later day.')).toBeVisible()
  await box(ben, 'The date').fill(inDays(60))
  await expect(ben.getByText('It would be 20 days after the meeting.')).toBeVisible()
  await expect(ben.getByText('What an event needs before it is held:')).toBeVisible()
  await unknown(ben, 'The date').check()
  await button(ben, 'Add to the Agenda').click()
  await title(ben, 'Seed swap')
  await expect.poll(() => heard(ben)).toBe('Finn L. moves that the organization hold a seed swap on (the date: to be filled in at the meeting).')

  await ben.goto(`/${code}/notice`)
  await expect(ben.getByText('The notice has to say what is to be decided, and “Seed swap” still has a blank.')).toBeVisible()
  // It is only a warning.
  await expect(button(ben, 'Schedule the Notice')).toBeVisible()
  await ben.getByRole('link', { name: 'Fill It In' }).or(button(ben, 'Fill It In')).first().click()
  await title(ben, 'Seed swap')
  await box(ben, 'The date').fill(inDays(60))
  await button(ben, 'Fill It In').click()
  // The button says something else as soon as it is pressed: what it does is done once the page has no blank.
  await expect(main(ben).getByText('To be filled in at the meeting')).toHaveCount(0)
  await expect(button(ben, 'Fill It In')).toHaveCount(0)
  await ben.goto(`/${code}/notice`)
  await expect(ben.getByText('still has a blank')).toHaveCount(0)
})

test('whoever keeps the meetings makes templates, and what was made from one stays as it was', async ({ browser }) => {
  test.slow()
  const [vera, finn, ben] = await Promise.all(['vera', 'finn', 'ben'].map((who) => as(browser, who)))
  await expect(finn.getByRole('link', { name: 'Templates' })).toHaveCount(0)
  for (const path of ['/templates', '/templates/new', '/templates/buy']) expect((await finn.goto(path))!.status(), path).toBe(404)

  await vera.getByRole('link', { name: 'Templates' }).click()
  await title(vera, 'Templates')
  await vera.getByRole('link', { name: 'Add a Template' }).or(button(vera, 'Add a Template')).first().click()
  await title(vera, 'Add a template')
  const words = vera.getByLabel('The motion, with its blanks')
  await vera.getByLabel('What is it called?').fill(LEND)
  for (const [typed, says] of [
    ['the organization lend [what to [whom].', 'The bracket before “what to” is not closed. Put a ] after its name.'],
    ['the organization lend what] to [whom].', 'A bracket is closed that was not opened. Put a [ before the name.'],
    ['the organization lend [what] to [What].', 'Two blanks are called “What”. Give each a name of its own.'],
    ['the organization lend [] to [whom].', 'There is nothing between two of the brackets. Give that blank a name, such as [how much].'],
  ]) {
    await words.fill(typed)
    await button(vera, 'Next').click()
    await expect(vera.getByText(says)).toBeVisible()
    await expect(words).toHaveValue(typed)
  }
  await words.fill('the organization lend [what] to [whom] until [the day it comes back].')
  await button(vera, 'Next').click()
  await title(vera, LEND)
  // Nobody is offered it until each of its blanks was looked at.
  const code = await schedule(ben, { name: `Lending ${RUN}` })
  await finn.goto(`/${code}/add`)
  await expect(main(finn).getByRole('link', { name: 'Buy something' })).toBeVisible()
  await expect(finn.getByRole('link', { name: LEND })).toHaveCount(0)

  await blank(vera, 'Whom').getByRole('radio', { name: 'A member', exact: true }).check()
  await blank(vera, 'The day it comes back').getByRole('radio', { name: 'A date' }).check()
  await blank(vera, 'The day it comes back').getByRole('checkbox', { name: 'It can be left open until the meeting' }).check()
  await blank(vera, 'What').getByLabel('A word of help').fill('As it is written on it.')
  await expect(vera.getByText('As it is written on it.')).toBeVisible()
  await vera.getByText('A document goes with it', { exact: true }).click()
  await button(vera, 'Save the Template').click()
  await expect(vera.getByText('Say what the document is called.')).toBeVisible()
  await vera.getByText('A document goes with it', { exact: true }).click()
  await button(vera, 'Save the Template').click()
  await title(vera, 'Templates')

  // A member is asked for just that.
  await finn.goto(`/${code}/add`)
  await finn.getByRole('link', { name: LEND }).click()
  await title(finn, LEND)
  await box(finn, 'What').fill('the ladder')
  await box(finn, 'Whom').fill('Somebody else')
  await box(finn, 'Whom').press('Tab')
  await finn.getByLabel('What is it about?').fill('The ladder')
  await unknown(finn, 'The day it comes back').check()
  await button(finn, 'Add to the Agenda').click()
  await expect(finn.getByText('No member has that name. Write it as it is on your members’ list.')).toBeVisible()
  await box(finn, 'Whom').fill('eva s.')
  await box(finn, 'Whom').press('Tab')
  await button(finn, 'Add to the Agenda').click()
  await title(finn, 'The ladder')
  const was = 'Finn L. moves that the organization lend the ladder to Eva S. until (the day it comes back: to be filled in at the meeting).'
  await expect.poll(() => heard(finn)).toBe(was)
  const item = pathOf(finn)

  // Put in order, by its row and on its own page.
  const order = () => vera.getByRole('button', { name: /^Move .* up$/ }).evaluateAll((buttons) => buttons.map((one) => (one.getAttribute('aria-label') ?? one.textContent!).replace(/^Move | up$/g, '')))
  await expect.poll(order).toEqual(['Buy something', 'Take on a project', 'Hold an event', ...PEOPLE, LEND])
  await isTaken(vera.getByRole('button', { name: `Move ${LEND} up` }))
  await isSaved(vera, async () => {
    await vera.getByRole('button', { name: `Move ${LEND} up` }).click()
    await expect.poll(order).toEqual(['Buy something', 'Take on a project', 'Hold an event', PEOPLE[0], LEND, PEOPLE[1]])
  })
  await vera.getByRole('link', { name: LEND }).click()
  await expect(vera.getByText('Number 5 of 6.')).toBeVisible()
  await button(vera, 'Move Down').click()
  await expect(vera.getByText('Number 6 of 6.')).toBeVisible()

  // Changed, and then gone: the motion that was made from it is as it was.
  await words.fill('the organization lend [what] to [whom] for nothing.')
  await button(vera, 'Save').click()
  await expect(vera.getByText('Saved.')).toBeVisible()
  await finn.goto(item)
  await expect.poll(() => heard(finn)).toBe(was)
  await finn.goto(`/${code}/add`)
  await expect(finn.getByText('for nothing')).toBeVisible()
  await button(vera, 'Take it away').click()
  await button(vera, 'Take It Away').click()
  await button(vera.getByRole('alertdialog'), 'Take It Away').click()
  await title(vera, 'Templates')
  await expect(vera.getByRole('link', { name: LEND })).toHaveCount(0)
  await finn.goto(item)
  await expect.poll(() => heard(finn)).toBe(was)
  await box(finn, 'The day it comes back').fill(inDays(70))
  await button(finn, 'Fill It In').click()
  await expect.poll(() => heard(finn)).not.toBe(was)
})

test('one that comes with the site is left out and put back, and another starts from it', async ({ browser }) => {
  const [ben, finn] = await Promise.all([as(browser, 'ben'), as(browser, 'finn')])
  const code = await schedule(ben, { name: `Left out ${RUN}` })
  await ben.goto('/templates/event')
  await expect(ben.getByText("It comes with this site, so it can’t be changed.")).toBeVisible()
  await button(ben, 'Leave It Out').click()
  await expect(ben.getByText('It is left out, so nobody is offered it.')).toBeVisible()
  await finn.goto(`/${code}/add`)
  await expect(main(finn).getByRole('link', { name: 'Buy something' })).toBeVisible()
  await expect(finn.getByRole('link', { name: 'Hold an event' })).toHaveCount(0)
  expect((await finn.goto(`/${code}/add/event`))!.status()).toBe(404)
  await ben.goto('/templates')
  await button(sectionOf(ben, 'Left out'), 'Put It Back').click()
  await expect(ben.getByRole('heading', { name: 'Left out' })).toHaveCount(0)
  expect((await finn.goto(`/${code}/add/event`))!.status()).toBe(200)

  await ben.goto('/templates/project')
  await ben.getByRole('link', { name: 'Start From This One' }).or(button(ben, 'Start From This One')).first().click()
  await title(ben, 'Start a template from “Take on a project”')
  await expect(ben.getByLabel('The motion, with its blanks')).toHaveValue('the organization take on the project “[name]”, with an overall budget of [how much], as its document has it.')
  await ben.getByLabel('What is it called?').fill(`Mend something ${RUN}`)
  await button(ben, 'Next').click()
  await title(ben, `Mend something ${RUN}`)
  // What each blank asks for came along, and so did the document.
  await expect(blank(ben, 'How much').getByRole('radio', { name: 'An amount of money' })).toBeChecked()
  await expect(ben.getByLabel('What is that called?')).toHaveValue('the project document')
  await button(ben, 'Take it away').click()
  await button(ben, 'Take It Away').click()
  await button(ben.getByRole('alertdialog'), 'Take It Away').click()
  await title(ben, 'Templates')
})

test('all of it works without JavaScript', async ({ browser }) => {
  test.slow()
  const [ben, eva] = await Promise.all(['ben', 'eva'].map((who) => as(browser, who, { javaScriptEnabled: false, viewport: { width: 390, height: 740 } })))
  const named = (name: string) => `By hand: ${name} ${RUN}`
  const code = await schedule(ben, { name: named('a meeting') })
  await eva.goto(`/${code}/add`)
  await eva.getByRole('link', { name: 'Take on a project' }).click()
  await title(eva, 'Take on a project')
  await box(eva, 'Name').fill('Cold frame')
  await eva.getByLabel('What is it about?').fill(named('a frame'))
  await expect(eva.getByText('Who finds out?')).toBeHidden()
  await blank(eva, 'How much').getByText("I don’t know yet").click()
  await expect(box(eva, 'How much')).toHaveCount(0)
  await expect(blank(eva, 'How much').locator('p:visible', { hasText: /^How much$/ })).toHaveCount(1)
  await expect(blank(eva, 'How much').getByText('Which committee?')).toBeHidden()
  await blank(eva, 'How much').getByText('Have a committee work it out').click()
  await expect(blank(eva, 'How much').getByText('Which committee?')).toBeVisible()
  await blank(eva, 'How much').getByText('Tool Committee').click()
  await fits(eva)
  await button(eva, 'Add to the Agenda').click()
  await title(eva, named('a frame'))
  // Its document is added on the page of the motion.
  await expect(eva.getByText('Eva S. suggests that the Tool Committee works out how much.')).toBeVisible()
  await expect(eva.getByText('Still to be added: the project document.')).toBeVisible()
  const upload = eva.locator('form', { hasText: 'Add the project document' })
  await upload.locator('input[type=file]').setInputFiles(pdf('frame'))
  await button(eva, 'Add the File').first().click()
  await expect(eva.getByRole('link', { name: 'The project document: frame.pdf' })).toBeVisible()
  await box(eva, 'How much').fill('a lot')
  await button(eva, 'Fill It In').click()
  await expect(eva.getByText('That is no amount. Write it as 40, or 12.50.')).toBeVisible()
  await box(eva, 'How much').fill('1,250.50')
  await button(eva, 'Fill It In').click()
  await expect.poll(() => heard(eva)).toBe('Eva S. moves that the organization take on the project “Cold frame”, with an overall budget of $1,250.50, as its document has it.')
  await fits(eva)

  await ben.goto('/templates/new')
  await ben.getByLabel('What is it called?').fill(named('mend'))
  await ben.getByLabel('The motion, with its blanks').fill('I move that the organization mend [what] by [when].')
  await button(ben, 'Next').click()
  await title(ben, named('mend'))
  await blank(ben, 'When').getByText('A date', { exact: true }).click()
  await blank(ben, 'When').getByText('It can be left open until the meeting').click()
  await button(ben, 'Save the Template').click()
  await title(ben, 'Templates')
  await fits(ben)
  await ben.getByRole('link', { name: named('mend') }).click()
  await expect(ben.getByLabel('The motion, with its blanks')).toHaveValue('the organization mend [what] by [when].')
  // Without a script a radio button is the browser's own, which has no role here.
  await expect(ben.locator('input[type=radio][value="date"]:checked')).toHaveCount(1)
  await button(ben, 'Move Up').click()
  await expect(ben.getByText('Number 5 of 6.')).toBeVisible()
  await fits(ben)
  await eva.goto(`/${code}/add`)
  await eva.getByRole('link', { name: named('mend') }).click()
  await box(eva, 'What').fill('the gate')
  await box(eva, 'When').fill(inDays(3))
  await eva.getByLabel('What is it about?').fill(named('the gate'))
  await button(eva, 'Add to the Agenda').click()
  await title(eva, named('the gate'))
  await expect.poll(() => heard(eva)).toMatch(/^Eva S\. moves that the organization mend the gate by \w+, /)
  await button(ben, 'Take It Away').click()
  await title(ben, 'Templates')
  await expect(ben.getByRole('link', { name: named('mend') })).toHaveCount(0)
})

test('its pages fit a phone, a tablet, and a desk, light and dark', async ({ browser }) => {
  test.slow()
  const page = await as(browser, 'ben', PHONE)
  const code = await schedule(page, { name: `Widths ${RUN}` })
  await add(page, code, 'The wheelbarrows by the north gate', 'the organization mend all three wheelbarrows before the seed swap.')
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 700 })
      for (const path of ['/templates', '/templates/new', '/templates/new/project', '/templates/buy', `/${code}/add`, `/${code}/add/buy`, `/${code}/add/project`, `/${code}/add/event`, `/${code}/add/motion`]) {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await fits(page, `${path} at ${width}`)
      }
    }
  }
})

test('has a template of the organization’s own for what somebody moves on the evening', async ({ browser }) => {
  test.setTimeout(120_000)
  const keep = await as(browser, 'ben')
  const its = `Thank somebody ${RUN}`
  await goTo(keep, '/templates')
  await keep.getByRole('link', { name: 'Add a Template' }).or(button(keep, 'Add a Template')).first().click()
  await title(keep, 'Add a template')
  await keep.getByLabel('What is it called?').fill(its)
  await keep.getByLabel('The motion, with its blanks').fill('the board thank [whom] for [what].')
  await button(keep, 'Next').click()
  await title(keep, its)
  await button(keep, 'Save the Template').click()
  await expect(keep.locator('form[aria-busy="true"]')).toHaveCount(0)

  // The board's, which needs no second.
  const code = await begun(keep, { name: `Own words ${RUN}`, body: 'board', items: [BENCHES] })
  await keep.getByRole('link', { name: 'A Motion Was Made' }).click()
  await keep.getByRole('link', { name: its, exact: true }).click()
  await keep.getByRole('textbox', { name: 'Whom', exact: true }).fill('Eva S.')
  await keep.getByLabel('Who moved it?').fill('Cleo M.')
  await keep.getByLabel('Who moved it?').press('Tab')
  await fits(keep)
  await press(keep, 'Put It on the Screen')
  await expect(heading(keep)).toContainText('Cleo M. moved that the board thank Eva S. for')
  // What nobody has said yet is asked for before anybody votes.
  await expect(button(keep, 'Put It to a Vote')).toHaveCount(0)
  await keep.getByRole('textbox', { name: 'What', exact: true }).fill('the benches')
  await press(keep, 'Write It Down')
  await press(keep, 'No Objection')
  await expect(heading(keep)).toContainText('moved that the board thank Eva S. for the benches')
  await press(keep, 'Put It to a Vote')
  await press(keep, 'Adopted')
  const cleo = await as(browser, 'cleo', PHONE)
  await goTo(cleo, `/${code}/live`)
  await expect(cleo.getByText('thank Eva S. for the benches', { exact: false }).first()).toBeVisible()

  await goTo(keep, '/templates')
  await keep.getByRole('link', { name: its }).click()
  await button(keep, 'Take it away').click()
  await button(keep, 'Take It Away').click()
  await button(keep.getByRole('alertdialog'), 'Take It Away').click()
  await title(keep, 'Templates')
})
