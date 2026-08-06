import { PrismaClient, MatchStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Clean existing data
  await prisma.chatMessage.deleteMany({});
  await prisma.matchEvent.deleteMany({});
  await prisma.matchStat.deleteMany({});
  await prisma.match.deleteMany({});
  await prisma.team.deleteMany({});

  // Seed Teams
  const arsenal = await prisma.team.create({
    data: {
      name: 'Arsenal',
      shortCode: 'ARS',
      crestUrl: 'https://upload.wikimedia.org/wikipedia/en/5/53/Arsenal_FC.svg',
    },
  });

  const chelsea = await prisma.team.create({
    data: {
      name: 'Chelsea',
      shortCode: 'CHE',
      crestUrl: 'https://upload.wikimedia.org/wikipedia/en/c/cc/Chelsea_FC.svg',
    },
  });

  const manCity = await prisma.team.create({
    data: {
      name: 'Manchester City',
      shortCode: 'MCI',
      crestUrl: 'https://upload.wikimedia.org/wikipedia/en/e/eb/Manchester_City_FC_badge.svg',
    },
  });

  const liverpool = await prisma.team.create({
    data: {
      name: 'Liverpool',
      shortCode: 'LIV',
      crestUrl: 'https://upload.wikimedia.org/wikipedia/en/0/0c/Liverpool_FC.svg',
    },
  });

  const realMadrid = await prisma.team.create({
    data: {
      name: 'Real Madrid',
      shortCode: 'RMA',
      crestUrl: 'https://upload.wikimedia.org/wikipedia/en/5/56/Real_Madrid_CF.svg',
    },
  });

  const barcelona = await prisma.team.create({
    data: {
      name: 'Barcelona',
      shortCode: 'BAR',
      crestUrl: 'https://upload.wikimedia.org/wikipedia/en/4/47/FC_Barcelona_%28crest%29.svg',
    },
  });

  const now = new Date();

  // Create initial matches
  const matchPairs = [
    { home: arsenal, away: chelsea },
    { home: manCity, away: liverpool },
    { home: realMadrid, away: barcelona },
    { home: arsenal, away: manCity },
  ];

  for (const pair of matchPairs) {
    const match = await prisma.match.create({
      data: {
        homeTeamId: pair.home.id,
        awayTeamId: pair.away.id,
        status: MatchStatus.NOT_STARTED,
        minute: 0,
        homeScore: 0,
        awayScore: 0,
        kickoffAt: now,
        stats: {
          create: {
            possessionHome: 50,
            possessionAway: 50,
            shotsHome: 0,
            shotsAway: 0,
            shotsOnTargetHome: 0,
            shotsOnTargetAway: 0,
            cornersHome: 0,
            cornersAway: 0,
            foulsHome: 0,
            foulsAway: 0,
          },
        },
      },
    });
    console.log(`Created match: ${pair.home.shortCode} vs ${pair.away.shortCode} (${match.id})`);
  }

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
