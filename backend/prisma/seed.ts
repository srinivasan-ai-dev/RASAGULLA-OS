import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Initializing RASAGULLA database...');

  // Starter contacts so users can immediately test calling, WhatsApp, or GPay/UPI
  // (Users can add, edit, or delete real contacts via voice or UI at any time)
  const contacts = [
    {
      name: 'Priya',
      phone: '+919840011223',
      upiId: 'priya@okaxis',
      relation: 'Daughter',
    },
    {
      name: 'Karthik',
      phone: '+919840022334',
      upiId: 'karthik@okicici',
      relation: 'Son',
    },
    {
      name: 'Dr. Sharma',
      phone: '+919840033445',
      upiId: 'drsharma@okhdfcbank',
      relation: 'Family Doctor',
    },
    {
      name: 'BESCOM Electricity',
      phone: '+918022223333',
      upiId: 'bescom@icici',
      relation: 'Electricity Bill',
    },
  ];

  for (const contact of contacts) {
    await prisma.contact.upsert({
      where: { name: contact.name },
      update: {
        phone: contact.phone,
        upiId: contact.upiId,
        relation: contact.relation,
      },
      create: contact,
    });
  }

  console.log('Initialization complete (zero fake history seeded).');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
