import crypto from 'node:crypto';

function generarHashScrypt(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

const idsProfesionales = [
  'prof-pablo-murillo',
  'prof-patricia-perez',
  'prof-diego-ruiz',
  'prof-amalia-castano',
  'prof-laura-lazaro',
  'prof-carol-adiego',
  'prof-cristina-marin',
  'prof-adrian-maximiano',
  'prof-ana-zepeda',
  'prof-berta-murillo',
  'prof-ainhoa-lacaba',
  'prof-sara',
];

const passwordBase = process.argv[2] || 'CambiarClave2026!';

console.log(`Generando hashes con clave base: "${passwordBase}"\n`);

for (const id of idsProfesionales) {
  console.log(`${id} => ${generarHashScrypt(passwordBase)}`);
}
