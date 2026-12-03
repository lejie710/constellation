/**
 * The SQL of the questions the page offers: the text of the pipeline's own
 * files, imported as text. There is one copy of each query; the pipeline runs
 * it to write `answers.json`, and the browser runs the same characters.
 *
 * `sql` returns the row the answer's sentence is composed from; `lights`
 * returns the catalogue numbers of the objects the answer is about.
 */
import junkShareLights from '../../pipeline/sql/lights/junk_share.sql?raw';
import largestDebrisCloudLights from '../../pipeline/sql/lights/largest_debris_cloud.sql?raw';
import oldestInOrbitLights from '../../pipeline/sql/lights/oldest_in_orbit.sql?raw';
import starlinkShareLights from '../../pipeline/sql/lights/starlink_share.sql?raw';
import thisYearUpAndDownLights from '../../pipeline/sql/lights/this_year_up_and_down.sql?raw';
import workingLaunchedSinceLights from '../../pipeline/sql/lights/working_launched_since.sql?raw';
import junkShareSql from '../../pipeline/sql/questions/junk_share.sql?raw';
import largestDebrisCloudSql from '../../pipeline/sql/questions/largest_debris_cloud.sql?raw';
import oldestInOrbitSql from '../../pipeline/sql/questions/oldest_in_orbit.sql?raw';
import starlinkShareSql from '../../pipeline/sql/questions/starlink_share.sql?raw';
import thisYearUpAndDownSql from '../../pipeline/sql/questions/this_year_up_and_down.sql?raw';
import workingLaunchedSinceSql from '../../pipeline/sql/questions/working_launched_since.sql?raw';
import type { QuestionId } from '../core/answer-words.ts';

export interface QuestionSql {
  readonly sql: string;
  readonly lights: string;
}

export const QUESTION_SQL: Readonly<Record<QuestionId, QuestionSql>> = {
  starlink_share: { sql: starlinkShareSql, lights: starlinkShareLights },
  working_launched_since: { sql: workingLaunchedSinceSql, lights: workingLaunchedSinceLights },
  junk_share: { sql: junkShareSql, lights: junkShareLights },
  largest_debris_cloud: { sql: largestDebrisCloudSql, lights: largestDebrisCloudLights },
  oldest_in_orbit: { sql: oldestInOrbitSql, lights: oldestInOrbitLights },
  this_year_up_and_down: { sql: thisYearUpAndDownSql, lights: thisYearUpAndDownLights },
};
