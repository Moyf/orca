if(process.argv[1]?.replaceAll('\\','/').endsWith('/config/scripts/test-runtime/execution-policy/run-vitest.mjs')&&process.argv[2]==='run'){
  process.env.PAIR_SIDE='gate-'+process.pid
  process.argv.push('--reporter=default','--reporter=../panel-pair.mjs')
}
