export const SIMULATOR_CONFIG = {
  POISSON_GOALS_LAMBDA: 2.5,
  POISSON_YELLOW_LAMBDA: 3.5,
  RED_CARD_PROBABILITY: 0.08,
  SUBS_PER_TEAM_MIN: 3,
  SUBS_PER_TEAM_MAX: 5,
  FOUL_INTERVAL_MIN: 2,
  FOUL_INTERVAL_MAX: 3,
  SHOT_INTERVAL_MIN: 3,
  SHOT_INTERVAL_MAX: 5,
};

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function poissonRandom(lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

export const SAMPLE_PLAYERS: Record<string, string[]> = {
  ARS: ['Bukayo Saka', 'Gabriel Martinelli', 'Martin Odegaard', 'Declan Rice', 'Kai Havertz', 'Gabriel Jesus'],
  CHE: ['Cole Palmer', 'Enzo Fernandez', 'Nicolas Jackson', 'Raheem Sterling', 'Conor Gallagher', 'Moises Caicedo'],
  MCI: ['Erling Haaland', 'Kevin De Bruyne', 'Phil Foden', 'Julian Alvarez', 'Bernardo Silva', 'Rodri'],
  LIV: ['Mohamed Salah', 'Darwin Nunez', 'Luis Diaz', 'Alexis Mac Allister', 'Dominik Szoboszlai', 'Trent Alexander-Arnold'],
  RMA: ['Vinicius Jr', 'Jude Bellingham', 'Rodrygo', 'Kylian Mbappe', 'Luka Modric', 'Federico Valverde'],
  BAR: ['Lamine Yamal', 'Robert Lewandowski', 'Raphinha', 'Pedri', 'Gavi', 'Frenkie de Jong'],
};

export function getRandomPlayer(shortCode?: string): string {
  const players = (shortCode && SAMPLE_PLAYERS[shortCode]) || [
    'Player A', 'Player B', 'Player C', 'Star Striker', 'Midfield Maestro', 'Winger'
  ];
  return players[randInt(0, players.length - 1)];
}
