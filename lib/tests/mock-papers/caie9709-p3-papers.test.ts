import { describe, expect, it } from "vitest";

import { CAIE9709_P3_WRITTEN_PAPERS } from "./caie9709-p3-written-papers";
import type { LongQuestion } from "@/lib/tests/questions/types";
import { CAIE9709_QUESTIONS } from "@/lib/tests/questions/caie9709";
import { CAIE9709_P3_ACTIVE_TARGETED_IDS as CAIE9709_P3_CANDIDATE_TARGETED_IDS } from "@/lib/tests/questions/caie9709";
import { CAIE9709_TEST } from "@/lib/tests/caie9709-test";

const expectedTopics = new Set([
  "caie9709-algebra",
  "caie9709-log-exp",
  "caie9709-trig",
  "caie9709-differentiation",
  "caie9709-integration",
  "caie9709-numerical",
  "caie9709-vectors",
  "caie9709-de",
  "caie9709-complex",
]);

describe("CAIE 9709 P3 fixed written papers", () => {
  it("publishes the current 16-paper and June 2026 calibration status", () => {
    expect(CAIE9709_TEST.formatZh).toContain("当前 16 套");
    expect(CAIE9709_TEST.statusNote).toContain("Pure 3");
    expect(CAIE9709_TEST.statusNote).not.toMatch(/参考用户|中国区|9709\/15|44\/88/);
    expect(CAIE9709_TEST.statusNote).not.toMatch(/印度卷|待取得/);
  });

  it("contains sixteen complete 110-minute, 75-mark papers", () => {
    expect(CAIE9709_P3_WRITTEN_PAPERS).toHaveLength(16);

    for (const paper of CAIE9709_P3_WRITTEN_PAPERS) {
      expect(paper.testId).toBe("caie9709");
      expect(paper.modules).toHaveLength(1);

      const paperModule = paper.modules[0];
      expect(paperModule.durationSec).toBe(110 * 60);
      expect(paperModule.questions).toHaveLength(11);
      expect(paperModule.questions.every((question) => question.type === "long")).toBe(true);

      const questions = paperModule.questions.filter(
        (question): question is LongQuestion => question.type === "long",
      );
      expect(questions.reduce((sum, question) => sum + question.totalMarks, 0)).toBe(75);
      expect(questions.some((question) => question.topicId === "caie9709-differentiation")).toBe(true);
      expect(questions.some((question) => question.topicId === "caie9709-integration")).toBe(true);

      for (const question of questions) {
        expect(question.parts.reduce((sum, part) => sum + part.marks, 0)).toBe(question.totalMarks);
      }
    }
  });

  it("uses 176 unique questions and covers only the nine P3 topics", () => {
    const questions = CAIE9709_P3_WRITTEN_PAPERS
      .flatMap((paper) => paper.modules[0].questions)
      .filter((question): question is LongQuestion => question.type === "long");
    const ids = new Set(questions.map((question) => question.id));
    const topics = new Set(questions.map((question) => question.topicId));

    expect(questions).toHaveLength(176);
    expect(ids.size).toBe(176);
    expect(CAIE9709_QUESTIONS).toHaveLength(176);
    expect(topics).toEqual(expectedTopics);
  });

  it("makes exactly half of the 88 new questions candidate-error targeted", () => {
    const newQuestions = CAIE9709_P3_WRITTEN_PAPERS
      .slice(8)
      .flatMap((paper) => paper.modules[0].questions)
      .filter((question): question is LongQuestion => question.type === "long");

    expect(newQuestions).toHaveLength(88);
    expect(CAIE9709_P3_CANDIDATE_TARGETED_IDS.size).toBe(44);
    expect(newQuestions.filter((question) => CAIE9709_P3_CANDIDATE_TARGETED_IDS.has(question.id))).toHaveLength(44);
    expect([...CAIE9709_P3_CANDIDATE_TARGETED_IDS].every((id) => newQuestions.some((question) => question.id === id))).toBe(true);
  });

  it("keeps candidate-error skills even when the linked tasks change question positions", () => {
    const newPapers = CAIE9709_P3_WRITTEN_PAPERS.slice(8);

    for (const paper of newPapers) {
      const questions = paper.modules[0].questions.filter(
        (question): question is LongQuestion => question.type === "long",
      );
      expect(questions[0].topicId).toBe("caie9709-algebra");
      const expansion = questions.find(q => q.parts.some(p => /binomial expansions/i.test(p.question)))!;
      expect(expansion.parts.some(p => /interval of validity/i.test(p.question))).toBe(true);
      expect(CAIE9709_P3_CANDIDATE_TARGETED_IDS.has(expansion.id)).toBe(true);
      const model = questions.find(q => q.topicId === "caie9709-log-exp")!;
      expect(model.parts.some(part => /not merely.*ln k/i.test(part.question))).toBe(true);
      const normal = questions.find(q => q.topicId === "caie9709-differentiation")!;
      expect(normal.parts.some(part => /normal/i.test(part.question))).toBe(true);
      const numerical = questions.find(q => q.topicId === "caie9709-numerical")!;
      expect(numerical.parts.some(part => /at least 5 decimal places/i.test(part.question))).toBe(true);
      const integration = questions.find(q => q.topicId === "caie9709-integration")!;
      expect(CAIE9709_P3_CANDIDATE_TARGETED_IDS.has(integration.id)).toBe(true);
      expect(integration.parts.some(part => /Hence|Deduce|same substitution/i.test(part.question))).toBe(true);
    }

    for (const paper of newPapers.slice(0, 4)) {
      const vectorQuestion = paper.modules[0].questions.find(q => q.topicId === "caie9709-vectors") as LongQuestion;
      const prompt = vectorQuestion.parts.map((part) => part.question).join(" ");
      expect(vectorQuestion.topicId).toBe("caie9709-vectors");
      expect(vectorQuestion.totalMarks).toBe(12);
      expect(prompt).toMatch(/trapezium|exactly one pair|classify/);
      expect(prompt).toMatch(/distance/);
      expect(prompt).toMatch(/area/);
    }
  });

  it("passes answer-completeness and exact-duplicate audits", () => {
    const questions = CAIE9709_P3_WRITTEN_PAPERS
      .flatMap((paper) => paper.modules[0].questions)
      .filter((question): question is LongQuestion => question.type === "long");
    const fingerprints = new Set<string>();

    for (const question of questions) {
      const fingerprint = [question.context ?? "", ...question.parts.map((part) => part.question)]
        .join(" ")
        .toLocaleLowerCase()
        .replace(/\\[a-z]+/g, "")
        .replace(/[^a-z0-9+\-]+/g, " ")
        .trim();
      expect(fingerprint.length, `${question.id} fingerprint`).toBeGreaterThan(0);
      expect(fingerprints.has(fingerprint), `duplicate question: ${question.id}`).toBe(false);
      fingerprints.add(fingerprint);

      expect(question.fullSolution).toBe(question.parts.map((part) => `${part.label} ${part.solutionOutline}`).join("\n\n"));
      for (const part of question.parts) {
        expect(part.question.length, `${question.id} prompt`).toBeGreaterThan(10);
        expect(part.solutionOutline.length, `${question.id} solution`).toBeGreaterThan(20);
        expect(part.solutionOutline).not.toMatch(/TODO|TBC|待补|略$/i);
      }
    }
  });

  it("covers the P3 syllabus without treating authored difficulty labels as independent validation", () => {
    for (const paper of CAIE9709_P3_WRITTEN_PAPERS) {
      const questions = paper.modules[0].questions.filter(
        (question): question is LongQuestion => question.type === "long",
      );
      const topicCounts = new Map<string, number>();

      for (const question of questions) {
        topicCounts.set(question.topicId, (topicCounts.get(question.topicId) ?? 0) + 1);
      }

      expect(topicCounts.size, paper.id).toBeGreaterThanOrEqual(8);
      expect(Math.max(...topicCounts.values()), paper.id).toBeLessThanOrEqual(3);
      expect(paper.title).not.toMatch(/刁钻|全真/);
      expect(paper.description).toContain("不代表与官方公开历年卷等难");
    }
  });

  it("recomputes all eight candidate-targeted iterative answers", () => {
    const iterate = (start: number, fn: (value: number) => number) => {
      let value = start;
      for (let index = 0; index < 200; index += 1) value = fn(value);
      return value.toFixed(4);
    };

    expect(iterate(1.7, (x) => Math.cbrt(7 - x))).toBe("1.7392");
    expect(iterate(1, (x) => Math.log(4 - x))).toBe("1.0737");
    expect(iterate(1, (x) => Math.acos(x / 2))).toBe("1.0299");
    expect(iterate(1, (x) => Math.log(3 / x))).toBe("1.0499");
    expect(iterate(1.3, (x) => Math.cbrt(5 - 2 * x))).toBe("1.3283");
    expect(iterate(0.5, (x) => Math.exp(-x))).toBe("0.5671");
    expect(iterate(2.2, (x) => 3 - Math.log(x))).toBe("2.2079");
    expect(iterate(1.5, (x) => Math.sqrt(2 + Math.log(x)))).toBe("1.5645");
  });
});
