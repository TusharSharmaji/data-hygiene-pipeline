import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSampleDataset } from './synth';
import { getSampleRulesConfig, inferConfig, toSnakeCase } from './autoconfig';
import { parseDelimitedText, parseJsonDataset, toCsv } from './csv';
import { dumpRulesYaml, parseRulesYaml } from './yaml';
import { runPipeline } from './pipeline';
import { buildHtmlReport } from './report';

test('toSnakeCase converts mixed header names cleanly', () => {
  assert.equal(toSnakeCase('Customer ID'), 'customer_id');
  assert.equal(toSnakeCase('AnnualIncomeUSD'), 'annual_income_usd');
  assert.equal(toSnakeCase('  Email Address  '), 'email_address');
});

test('CSV parser handles quoted commas and delimiter auto-detection', () => {
  const csv = 'Name,Note,Age\n"Patel, Aarav","VIP, tier 1",34\nMaya,Standard,29';
  const parsed = parseDelimitedText(csv);
  assert.deepEqual(parsed.columns, ['Name', 'Note', 'Age']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].Name, 'Patel, Aarav');
  assert.equal(parsed.rows[0].Note, 'VIP, tier 1');

  const roundTrip = toCsv(parsed.rows, parsed.columns);
  const reparsed = parseDelimitedText(roundTrip);
  assert.equal(reparsed.rows[0].Name, 'Patel, Aarav');
});

test('JSON parser normalizes array of objects', () => {
  const parsed = parseJsonDataset(JSON.stringify([{ id: 1, val: 'a' }, { id: 2, val: 'b' }]));
  assert.deepEqual(parsed.columns, ['id', 'val']);
  assert.equal(parsed.rows.length, 2);
});

test('YAML dump and parse round-trips RulesConfig cleanly', () => {
  const cfg = getSampleRulesConfig(true, false);
  const yamlText = dumpRulesYaml(cfg);
  const parsed = parseRulesYaml(yamlText);
  assert.equal(parsed.columns.age.type, 'int');
  assert.equal(parsed.columns.age.min, 18);
  assert.equal(parsed.columns.age.max, 110);
  assert.equal(parsed.dedupe?.fuzzy, true);
  assert.equal(parsed.imputation.mode, 'auto');
});

test('runPipeline executes all stages, improves quality score, and logs row work', () => {
  const sample = generateSampleDataset(500);
  const cfg = getSampleRulesConfig(true, false);
  const stagesSeen: string[] = [];
  const res = runPipeline(sample.rows, sample.columns, cfg, (stage) => {
    stagesSeen.push(stage);
  });

  assert.equal(stagesSeen.length, 9);
  assert.equal(res.summary.rows_in, 500);
  assert.ok(res.summary.rows_clean > 350, 'should retain most valid rows');
  assert.ok(res.summary.rows_rejected > 0, 'should quarantine or dedupe messy rows');
  assert.ok(res.summary.rows_worked_on > 0, 'should record row-level modifications');
  assert.ok(res.summary.total_actions > 0, 'should log granular work actions');
  assert.ok(
    res.summary.score_after > res.summary.score_before,
    `expected score_after (${res.summary.score_after}) > score_before (${res.summary.score_before})`,
  );
  assert.ok(res.summary.imputation?.method, 'should select a winning imputation method');
  assert.ok(res.work_log.length === res.summary.total_actions);

  const html = buildHtmlReport(res, 'customers_messy');
  assert.ok(html.includes('Data Hygiene Quality Report'));
  assert.ok(html.includes('Row-Level Work Showcase'));
});

test('inferConfig infers types and rules from arbitrary uploaded rows', () => {
  const rows = [
    { user_id: 'U-1', email: 'alice@example.com', score: '$420', joined: '01/15/2024' },
    { user_id: 'U-2', email: 'bob@example.com', score: '$510', joined: '02/20/2024' },
    { user_id: 'U-3', email: 'carol@example.com', score: 'N/A', joined: '2024-03-10' },
  ];
  const cfg = inferConfig(rows, ['user_id', 'email', 'score', 'joined'], true, false);
  assert.equal(cfg.columns.email.format, 'email');
  assert.equal(cfg.columns.score.type, 'int');
  assert.equal(cfg.columns.score.format, 'currency');
  assert.equal(cfg.columns.joined.type, 'date');
});
