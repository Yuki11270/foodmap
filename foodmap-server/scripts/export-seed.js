'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const source = fs.readFileSync(path.resolve(__dirname, '../../foodmap-web/js/data.js'), 'utf8');
const sandbox = { window: {}, Date, Math, console };
vm.createContext(sandbox);
vm.runInContext(source, sandbox);
fs.writeFileSync(path.resolve(__dirname, '../src/main/resources/seed.json'), JSON.stringify(sandbox.window.DB, null, 2), 'utf8');
