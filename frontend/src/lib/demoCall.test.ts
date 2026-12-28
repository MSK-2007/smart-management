import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const srcPath = path.resolve('src/lib/demoCall.ts');
const tsCode = fs.readFileSync(srcPath, 'utf8');
const jsCode = stripTypeScriptTypes(tsCode);
const modUrl = `data:text/javascript;base64,${Buffer.from(jsCode).toString('base64')}`;
const {
  DEMO_CALL_LABEL,
  buildDemoCallAnnouncement,
  getDemoCallStateSequence,
} = await import(modUrl);

test('Demo call label clearly indicates simulated call with no real phone call', () => {
  assert.equal(DEMO_CALL_LABEL, 'SIMULATED CALL — NO REAL PHONE CALL');
});

test('Demo call generates English and Kannada announcements for token & counter', () => {
  const en = buildDemoCallAnnouncement('en', 'A-104', 'Counter 2 (#2)');
  assert.ok(en.includes('A-104'));
  assert.ok(en.includes('Counter 2 (#2)'));

  const kn = buildDemoCallAnnouncement('kn', 'A-104', 'Counter 2 (#2)');
  assert.ok(kn.includes('ಟೋಕನ್ A-104'));
  assert.ok(kn.includes('Counter 2 (#2)'));
});

test('Demo call state sequence covers Initiated -> Ringing -> Answered -> Completed and Failed', () => {
  assert.deepEqual(getDemoCallStateSequence(false), [
    'Initiated',
    'Ringing',
    'Answered',
    'Completed',
  ]);
  assert.deepEqual(getDemoCallStateSequence(true), [
    'Initiated',
    'Ringing',
    'Failed',
  ]);
});
