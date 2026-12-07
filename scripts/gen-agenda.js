const fs = require('fs'); 
const path = require('path'); 
const outDir = path.join('src', 'app', 'agenda'); 
fs.mkdirSync(outDir, { recursive: true }); 
const code = `'use client'; 
