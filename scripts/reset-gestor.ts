import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import 'dotenv/config';
import { hashearPassword } from '../src/lib/seguridadPassword';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) throw new Error('Falta ADMIN_PASSWORD en el entorno.');
  const hash = hashearPassword(password);
  await prisma.usuario.update({
    where: { email: 'gestor@clinica.local' },
    data: { passwordHash: hash, activo: true },
  });
  console.log('Contraseña del gestor actualizada para el smoke test local.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
