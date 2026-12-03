import { describe, expect, it } from 'vitest';
import { STORY_GROUP } from '../core/story-words.ts';
import { parseDrawnCsv, storyAttributesByObject } from './drawn-csv.ts';

const HEADER = 'norad_cat_id,object_class,operator,launch_year';

describe('what the story’s colours need of each object', () => {
  const drawn = parseDrawnCsv(
    [
      HEADER,
      '12,rocket_body,,1959',
      '25544,payload_working,,1998',
      '44714,payload_working,Starlink,2019',
      '44715,payload_not_working,Starlink,2019',
      '50000,debris,,2007',
      '50001,payload_status_not_recorded,,1964',
      '',
    ].join('\n'),
  );

  it('is matched to the worker’s objects by catalogue number, not by row', () => {
    const ids = Uint32Array.from([50001, 44715, 44714, 12, 25544, 50000]);
    const story = storyAttributesByObject(ids, drawn, 1957);
    expect([...story.groups]).toEqual([
      STORY_GROUP.rest,
      STORY_GROUP.rest,
      STORY_GROUP.starlink,
      STORY_GROUP.rest,
      STORY_GROUP.otherWorking,
      STORY_GROUP.rest,
    ]);
    expect([...story.junk]).toEqual([0, 1, 0, 1, 0, 1]);
    expect([...story.launchYears]).toEqual([1964, 2019, 2019, 1959, 1998, 2007]);
    expect(story.missing).toBe(0);
  });

  it('counts an object the file has no row for, and claims nothing about it', () => {
    const story = storyAttributesByObject(Uint32Array.from([25544, 99999]), drawn, 1957);
    expect(story.missing).toBe(1);
    expect(story.groups[1]).toBe(STORY_GROUP.rest);
    expect(story.junk[1]).toBe(0);
    expect(story.launchYears[1]).toBe(1957);
  });
});
