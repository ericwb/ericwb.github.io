import {execFileSync}from'node:child_process';
for(let map=1;map<=9;map++){try{const result=execFileSync(process.execPath,[new URL('./doom-boot.mjs',import.meta.url).pathname,String(map)],{encoding:'utf8',timeout:30000});console.log(result.trim())}catch(e){console.error(e.stdout,e.stderr);throw e}}
