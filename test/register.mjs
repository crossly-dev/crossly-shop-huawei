// Loaded with `node --import ./test/register.mjs`: lets the tests import the watch pages, whose
// `@system.*` imports only exist on the watch, by pointing them at the fakes in test/stubs.
// The tests word times for a watch whose clock is on UTC, whatever the machine they run on.
import { register } from 'node:module';

process.env.TZ = 'UTC';

register('./hooks.mjs', import.meta.url);
