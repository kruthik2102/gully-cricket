/* Changes while scoring: late players and overs. Run: node build.js && node test/e2e-live.js */
const path = require('path');
let pw;
try { pw = require('playwright'); } catch (e) { pw = require('/opt/npm-tools/node_modules/playwright'); }
const failures = [];
function check(cond, msg) { if (cond) console.log('  ✓ ' + msg); else { failures.push(msg); console.log('  ✗ ' + msg); } }

(async () => {
  const browser = await pw.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const act = (a, extra) => page.click('[data-act="' + a + '"]' + (extra || ''));
  const app = () => page.textContent('#app');
  const run = (n) => act('run', '[data-n="' + n + '"]');
  const names = (side) => page.evaluate((s) => { const d = GullyApp.data(); return d.matches[d.matches.length - 1].teams[s].players.map((p) => p.name).join(); }, side);
  const openers = async () => {
    await page.locator('[data-act="opener"][data-k="striker"]:not([disabled])').first().click();
    await page.locator('[data-act="opener"][data-k="nonStriker"]:not([disabled])').first().click();
    await page.locator('[data-act="opener"][data-k="bowler"]:not([disabled])').first().click();
    await act('startInnings');
  };

  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'test.html'));
  await page.fill('#regAdd', 'Kiran, Rahul, Arjun, Pradeep, Ravi'); await act('regAdd'); await act('regDone');
  await act('newMatch');
  await page.fill('#addA', 'Kiran, Rahul'); await act('addPlayer', '[data-side="A"]');
  await page.fill('#addB', 'Arjun, Pradeep'); await act('addPlayer', '[data-side="B"]');
  await act('toRules'); await act('toToss');
  await act('call', '[data-v="H"]'); await act('caller', '[data-v="A"]'); await act('realCoin'); await act('landed', '[data-v="H"]');
  await act('choice', '[data-v="bat"]'); await act('startMatch');
  await openers();

  console.log('Edit team');
  await run(4);
  await act('liveTeam');
  check((await page.locator('.roster li.fixed').count()) === 4 && (await page.locator('.roster button').count()) === 0, 'existing players have no edit or remove button');
  await act('liveAddReg', '[data-side="A"]');
  check((await names('A')) === 'Kiran,Rahul,Ravi', 'a regular joins in one tap');
  await page.fill('#liveB', 'suresh, kiran'); await page.press('#liveB', 'Enter');
  check((await names('B')) === 'Arjun,Pradeep,Suresh', 'typed name joins; a name already playing is refused');
  await page.locator('[data-act="liveRemove"]').last().click();
  check((await names('B')) === 'Arjun,Pradeep', 'a late player who has not played can be removed');
  await act('liveBack');
  check((await page.textContent('[data-act="undo"]')).includes('+Ravi'), 'undo names the late player');
  await act('undo');
  check((await names('A')) === 'Kiran,Rahul' && (await page.textContent('.score')).startsWith('4/0'), 'undo removes the player and keeps the score');
  await act('liveTeam'); await act('liveAddReg', '[data-side="A"]'); await act('liveBack');

  console.log('Change overs');
  for (let i = 0; i < 5; i++) await run(0);
  await page.click('#sheet [data-act="liveOvers"]');
  check(await page.isDisabled('[data-act="liveOversSave"]'), 'nothing to save until the overs change');
  await act('liveOversStep', '[data-v="1"]'); await act('liveOversSave');
  check((await page.textContent('.overs')).includes('/ 6'), 'scoreboard shows the new overs');
  check(await page.isVisible('#sheet [data-act="bowler"]'), 'the next-bowler picker comes back');
  await page.click('#sheet [data-act="liveOvers"]');
  for (let i = 0; i < 5; i++) await act('liveOversStep', '[data-v="-1"]');
  check(await page.isVisible('.over-warn') && await page.isDisabled('[data-act="liveOversStep"][data-v="-1"]'), 'cutting to the overs bowled warns, and stops there');
  await act('liveOversSave');
  check((await app()).includes('5 needed from 6 balls'), 'innings ends and the chase gets the same overs');
  await openers();
  await act('liveOvers'); await act('liveOversSet', '[data-v="2"]');
  check((await page.textContent('.over-new')).includes('5 needed from 12 balls'), 'chase: target stays, balls change');
  await act('liveOversSave');
  await page.reload();
  check((await page.textContent('.overs')).includes('/ 2'), 'changes survive a restart');
  await run(6);
  check((await page.evaluate(() => GullyApp.state().screen)) === 'result', 'match finishes normally');
  await act('rematch', '[data-v="edit"]');
  check((await app()).includes('Ravi'), 'the late player is in the team for the next match');
  check((await page.evaluate(() => GullyApp.state().draft.config.overs)) === 5, 'the next match goes back to the original overs');
  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
  await browser.close();
  console.log(failures.length ? '\nFAILED: ' + failures.join('; ') : '\nALL PASSED');
  process.exit(failures.length ? 1 : 0);
})();
