import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderCss, renderDart } from './render';

const out = join(__dirname, '..', 'generated');
writeFileSync(join(out, 'tokens.css'), renderCss());
writeFileSync(join(out, 'edu_tokens.dart'), renderDart());
console.log('Generated tokens.css and edu_tokens.dart');
