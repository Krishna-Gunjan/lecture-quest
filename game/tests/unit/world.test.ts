import { describe, expect, it } from 'vitest';
import { DECOR_SPOTS, pickTheme, planRooms, PUZZLE_SPOTS, spotsFor, topicProps } from '../../src/world/plan';

describe('the setting a lecture gets', () => {
  it('a photosynthesis lecture is set in the garden', () => {
    expect(pickTheme(['Photosynthesis', 'Chlorophyll absorbs light', 'Stomata and xylem in the leaf'])).toBe('garden');
  });

  it('rocks and minerals go to the mine, atoms to the lab, planets to space, history to the library', () => {
    expect(pickTheme(['Igneous rocks', 'How minerals form crystals'])).toBe('mine');
    expect(pickTheme(['Chemical reactions', 'Atoms bond into molecules'])).toBe('lab');
    expect(pickTheme(['The solar system', 'Planets orbit the sun under gravity'])).toBe('space');
    expect(pickTheme(['The French Revolution', 'The king and the treaty of 1789'])).toBe('library');
  });

  it('a lecture with none of the words is set in the classroom', () => {
    expect(pickTheme(['Supply curves', 'Marginal cost'])).toBe('classroom');
  });

  it('matches whole words only: "rocket" is not "rock", "planetary" is not "planet"', () => {
    expect(pickTheme(['rocket rocket rocket'])).toBe('space');
    expect(pickTheme(['planetary'])).toBe('classroom');
  });
});

describe('splitting ideas into rooms', () => {
  it('two ideas a room, then the final room for the boss', () => {
    const rooms = planRooms(['L1', 'L2', 'L3', 'L4'], true);
    expect(rooms.map(r => r.levelIds)).toEqual([['L1', 'L2'], ['L3', 'L4'], []]);
    expect(rooms.map(r => r.final)).toEqual([false, false, true]);
  });

  it('a last room of one idea joins the room before it', () => {
    expect(planRooms(['L1', 'L2', 'L3'], false).map(r => r.levelIds)).toEqual([['L1', 'L2', 'L3']]);
  });

  it('no levels still gives one room to stand in', () => {
    expect(planRooms([], false)).toEqual([{ index: 0, levelIds: [], final: true }]);
  });
});

describe('objects from the topic', () => {
  it('light calls for the sun lamp and water for the barrel, most hits first', () => {
    expect(topicProps('Light energy and water and more light and sunlight')).toEqual(['sunlamp', 'barrel']);
  });

  it('text with no topic words calls for nothing', () => {
    expect(topicProps('The quick brown fox')).toEqual([]);
  });
});

describe('where things stand', () => {
  it('each room gets every spot once, in the same order every time', () => {
    const a = spotsFor('lecture', 1), b = spotsFor('lecture', 1);
    expect(a).toEqual(b);
    expect(a.puzzles).toHaveLength(PUZZLE_SPOTS.length);
    expect(new Set(a.decor.map(s => `${s.x},${s.y}`)).size).toBe(DECOR_SPOTS.length);
  });

  it('no puzzle stands under the door', () => {
    for (const s of PUZZLE_SPOTS) expect(Math.abs(s.x - 1040) > 140 || s.y > 400).toBe(true);
  });
});
