/**
 * Programmatic test runner
 */
const { spawn } = require('node:child_process');
const { join } = require('node:path');

console.log('Starting automated test suite...');

// Spawn native test runner
const child = spawn(
  'node', 
  ['--test', join(__dirname, 'engine.test.js'), join(__dirname, 'formulas.test.js')], 
  { stdio: 'inherit', shell: true }
);

child.on('close', (code) => {
  if (code === 0) {
    console.log('\n✅ Automated test suite completed successfully!');
  } else {
    console.error(`\n❌ Test suite failed with exit code ${code}`);
    process.exit(code);
  }
});
