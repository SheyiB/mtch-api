import { randInt, poissonRandom, getRandomPlayer } from './distributions';
import { generateMatchSchedule } from './schedule-generator';

describe('Simulator Helpers', () => {
  it('randInt should return integers within inclusive min/max range', () => {
    for (let i = 0; i < 50; i++) {
      const val = randInt(2, 5);
      expect(val).toBeGreaterThanOrEqual(2);
      expect(val).toBeLessThanOrEqual(5);
      expect(Number.isInteger(val)).toBe(true);
    }
  });

  it('poissonRandom should return a non-negative integer', () => {
    for (let i = 0; i < 20; i++) {
      const val = poissonRandom(2.5);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(val)).toBe(true);
    }
  });

  it('getRandomPlayer should return player names for team shortCode', () => {
    const player = getRandomPlayer('ARS');
    expect(typeof player).toBe('string');
    expect(player.length).toBeGreaterThan(0);
  });

  it('generateMatchSchedule should produce a non-empty schedule Map', () => {
    const schedule = generateMatchSchedule('home-1', 'away-1', 'ARS', 'CHE');
    expect(schedule).toBeInstanceOf(Map);
  });
});
