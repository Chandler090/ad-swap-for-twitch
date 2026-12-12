// What a new install starts with, and that an update leaves everyone's settings alone.
// Runs the real background.js against a fake Chrome.
//
//   node test/install.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');

let failures = 0;
function check(name, cond) { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) failures++; }

async function run(reason, stored) {
  const order = [];
  let installed = null;
  const event = { addListener() {} };
  const chrome = {
    commands: { onCommand: event },
    runtime: { onMessage: event, onInstalled: { addListener(fn) { installed = fn; } } },
    permissions: { onAdded: event },
    storage: { local: {
      get(d, cb) { cb(Object.assign({}, d, stored)); },
      set(v, cb) { order.push('settings'); Object.assign(stored, v); if (cb) setTimeout(cb, 0); return Promise.resolve(); }
    } },
    tabs: { query(q, cb) { cb([{ id: 7 }]); } },
    scripting: { executeScript(o) { order.push(o.files[0]); return Promise.resolve(); } }
  };
  vm.runInNewContext(src, { chrome, Promise, Date, String, setTimeout });
  installed({ reason });
  await new Promise((r) => setTimeout(r, 20));
  return { stored, order };
}

(async function () {
  const fresh = await run('install', {});
  check('new install: the small player shows the streamer\'s clips', fresh.stored.mini === 'clips');
  check('new install: ads that can\'t be swapped are covered with the streamer\'s clips', fresh.stored.full === 'clips');
  check('new install: a break with no small player tries a reload', fresh.stored.reload === 'on');
  check('new install: stream fills the player, stream sound, no notification',
    fresh.stored.fit === 'fill' && fresh.stored.sound === 'stream' && fresh.stored.notify === 'off');
  check('new install: the settings are saved before open Twitch tabs get their copy',
    fresh.order.join() === 'settings,bridge.js,adswap.user.js');

  const old = await run('update', { mini: 'hide' });
  check('update: nobody\'s settings are touched, chosen or not', JSON.stringify(old.stored) === '{"mini":"hide"}');
  check('update: open Twitch tabs still get the new copy', old.order.join() === 'bridge.js,adswap.user.js');

  console.log(failures ? '\n' + failures + ' FAILED' : '\nALL PASSED');
  process.exit(failures ? 1 : 0);
})();
