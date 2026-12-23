const { createHash } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

// The public registration in the last accepted Play client, pinned after
// comparing Firebase Hosting and the Firebase Management API. No Admin SDK.
const fields = ['apiKey', 'appId', 'authDomain', 'databaseURL', 'messagingSenderId', 'projectId', 'storageBucket'];
const expected = '06ca00a3b1cd36611c0d002e8649fc3292c30d65dc1313574cfe5f62fe21714a';

function selectConfig(input) {
  if (!fields.every(field => typeof input?.[field] === 'string' && input[field])) {
    throw Error('Incomplete public registration');
  }
  const config = Object.fromEntries(fields.map(field => [field, input[field]]));
  const digest = createHash('sha256').update(JSON.stringify(config)).digest('hex');
  if (digest !== expected || config.projectId !== 'commai-b98fe') {
    throw Error('Voice client registration changed. Verify before building.');
  }
  return config;
}

async function prepare(env, request, write) {
  if (env.EAS_BUILD_PROFILE !== 'production-accounts' && env.VOICE_ACCOUNT_BUILD !== '1') return;
  if (env.EAS_BUILD_PROFILE !== 'production-accounts' || env.VOICE_ACCOUNT_BUILD !== '1' ||
      env.EAS_BUILD_PROJECT_ID !== '40248271-421a-4a83-bd92-16c7d4767eef' ||
      env.EAS_BUILD !== 'true' || env.EAS_BUILD_PLATFORM !== 'android') {
    throw Error('Wrong build context for Voice accounts');
  }
  const response = await request('https://commai-b98fe.web.app/__/firebase/init.json', {
    redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error('Public registration unavailable');
  const verified = selectConfig(await response.json());
  write(resolve(__dirname, '../accountRegistration.json'), JSON.stringify(verified));
}

module.exports = { selectConfig, prepare };
if (require.main === module) {
  prepare(process.env, fetch, writeFileSync).catch(() => {
    console.error('Could not verify Voice account configuration. Build stopped.');
    process.exitCode = 1;
  });
}
