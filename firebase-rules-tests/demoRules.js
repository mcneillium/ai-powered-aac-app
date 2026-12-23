/* eslint-env node */
// Compose only in a disposable emulator. firebase.json still deploys the private rules alone.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const base = JSON.parse(readFileSync(path.join(__dirname, '..', 'database.rules.json'), 'utf8'));
base.rules.boardSupport = require('./boardSupport.demo.json');
module.exports = JSON.stringify(base);
