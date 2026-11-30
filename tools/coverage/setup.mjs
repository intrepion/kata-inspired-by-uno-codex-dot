import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {afterAll} from 'vitest';
afterAll(()=>{
 fs.writeFileSync(path.join(process.env.PRISM_VITEST_RAW, 'vitest-'+randomUUID()+'.json'),JSON.stringify(globalThis.__coverage__??{}));
});
