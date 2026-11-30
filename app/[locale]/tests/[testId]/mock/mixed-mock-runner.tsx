"use client";

import { useState, useEffect, useEffectEvent, useRef } from "react";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { getTestById } from "@/lib/tests";
import { MAT_QUESTIONS } from "@/lib/tests/questions/mat";
import { STEP_QUESTIONS } from "@/lib/tests/questions/step";
import { ESAT_QUESTIONS } from "@/lib/tests/questions/esat";
import { TMUA_QUESTIONS } from "@/lib/tests/questions/tmua";
import { PAT_QUESTIONS } from "@/lib/tests/questions/pat";
import { LNAT_QUESTIONS } from "@/lib/tests/questions/lnat";
import { TARA_QUESTIONS } from "@/lib/tests/questions/tara";
import { BPHO_QUESTIONS } from "@/lib/tests/questions/bpho";
import { BMO_QUESTIONS } from "@/lib/tests/questions/bmo";
import { UCAT_QUESTIONS } from "@/lib/tests/questions/ucat";
import { IELTS_QUESTIONS } from "@/lib/tests/questions/ielts";
import { CSAT_QUESTIONS } from "@/lib/tests/questions/csat";
import type { Question, MCQQuestion, LongQuestion } from "@/lib/tests/questions/types";
import { MathRenderer } from "@/components/math-renderer";
import type { GradeRequest, GradeResponse } from "@/app/api/grade-answer/route";
import { createQuestionTelemetry, type QuestionTelemetrySnapshot, type QuestionTelemetryTracker } from "@/lib/tests/telemetry";
import { scoreObjectiveAnswer } from "@/lib/tests/objective-scoring";
import { persistExamSession } from "@/lib/tests/persist-session";
import {
  createAttemptId,
  examAttemptKey,
  parseExamAttempt,
  remainingAttemptSeconds,
  type ExamAttemptSnapshot,
} from "@/lib/tests/exam-progress";
import { useExamReliability } from "@/hooks/use-exam-reliability";
import { ExamReliabilityStatus } from "@/components/exam-reliability-status";
import { GradingTrustPanel } from "@/components/grading-trust-panel";
import { HandwrittenAnswerInput } from "@/components/handwritten-answer-input";
import { HandwritingRecognitionNote } from "@/components/handwriting-recognition-note";
import { hasAnswerContent, type AnswerImagesByPart } from "@/lib/tests/answer-images";

const QUESTION_BANKS: Record<string, Question[]> = {
  mat: MAT_QUESTIONS,
  step: STEP_QUESTIONS,
  esat: ESAT_QUESTIONS,
  tmua: TMUA_QUESTIONS,
  pat: PAT_QUESTIONS,
  lnat: LNAT_QUESTIONS,
  tara: TARA_QUESTIONS,
  bpho: BPHO_QUESTIONS,
  bmo: BMO_QUESTIONS,
  ucat: UCAT_QUESTIONS,
  ielts: IELTS_QUESTIONS,
  csat: CSAT_QUESTIONS,
};

type ExamState = "briefing" | "running" | "grading" | "results";

interface MCQAnswer {
  questionId: string;
  type: "mcq";
  selected: string | null;
}

interface LongAnswer {
  questionId: string;
  type: "long";
  works: Record<string, string>;
  answerImages?: AnswerImagesByPart;
}

type Answer = MCQAnswer | LongAnswer;

function isLongAnswerComplete(answer: LongAnswer, question: LongQuestion) {
  return question.parts.some((part) => hasAnswerContent(
    answer.works[part.label] ?? "",
    answer.answerImages?.[part.label] ?? [],
  ));
}

interface MixedAttemptPayload {
  presetId: string;
  queueIds: string[];
  currentIdx: number;
  answers: Answer[];
}

function isMixedAttemptPayload(payload: unknown): payload is MixedAttemptPayload {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as Partial<MixedAttemptPayload>;
  return (
    typeof value.presetId === "string" &&
    Array.isArray(value.queueIds) &&
    value.queueIds.every((id) => typeof id === "string") &&
    Number.isInteger(value.currentIdx) &&
    Array.isArray(value.answers)
  );
}

interface GradedResult {
  questionId: string;
  type: "mcq" | "long";
  correct?: boolean;
  earned?: number;
  max?: number;
  grading?: GradeResponse;
  gradingError?: string;
}

interface MockPreset {
  id: string;
  label: string;
  description: string;
  durationSec: number;
  mcqCount: number;
  longCount: number;
}

function parseDurationText(duration: string): number {
  const hours = duration.match(/(\d+(?:\.\d+)?)\s*(?:h|小时)/i);
  const minutes = duration.match(/(\d+)\s*(?:min|分钟)/i);
  return Math.round((hours ? Number(hours[1]) * 3600 : 0) + (minutes ? Number(minutes[1]) * 60 : 0));
}

function getMockPresets(testId: string, duration: string): MockPreset[] {
  if (testId === "ucat") {
    return [{
      id: "diagnostic",
      label: "UCAT 混合诊断",
      description: "四模块专项题混合训练；完整 184 题机考请进入固定计时练习卷。",
      durationSec: 30 * 60,
      mcqCount: 24,
      longCount: 0,
    }];
  }
  if (testId === "lnat") {
    return [{
      id: "section-a",
      label: "Section A",
      description: "42 道阅读理解选择题；Section B 写作请使用固定写作套卷",
      durationSec: 95 * 60,
      mcqCount: 42,
      longCount: 0,
    }];
  }
  if (testId === "tara") {
    return [{
      id: "reasoning-modules",
      label: "推理模块",
      description: "Critical Thinking 与 Problem Solving 共 44 道选择题；Writing Task 请使用固定写作套卷",
      durationSec: 80 * 60,
      mcqCount: 44,
      longCount: 0,
    }];
  }
  if (testId === "bpho") {
    return [{
      id: "round-1",
      label: "Round 1",
      description: "Section 1 独立短题 13 题 + Section 2 书面长题 2 题",
      durationSec: 160 * 60,
      mcqCount: 13,
      longCount: 2,
    }];
  }
  if (testId === "bmo") {
    return [
      {
        id: "smc",
        label: "SMC",
        description: "25 道难度递增短题；起始 25 分，答对 +4、答错 -1、空白 0",
        durationSec: 90 * 60,
        mcqCount: 25,
        longCount: 0,
      },
      {
        id: "bmo-1",
        label: "BMO1",
        description: "6 道完整证明题，按书面过程分步评分",
        durationSec: 210 * 60,
        mcqCount: 0,
        longCount: 6,
      },
    ];
  }
  return [{
    id: "representative",
    label: "综合模拟",
    description: "从当前题库抽取代表性选择题与书面题",
    durationSec: parseDurationText(duration) || 120 * 60,
    mcqCount: 20,
    longCount: 2,
  }];
}

function shuffle<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

function balancedSample<T extends Question>(items: T[], count: number): T[] {
  const grouped = new Map<string, T[]>();
  for (const item of shuffle(items)) {
    const group = grouped.get(item.topicId) ?? [];
    group.push(item);
    grouped.set(item.topicId, group);
  }
  const groups = [...grouped.values()];
  const selected: T[] = [];
  let round = 0;
  while (selected.length < count && groups.some((group) => group && group.length > round)) {
    for (const group of shuffle(groups)) {
      const item = group?.[round];
      if (item) selected.push(item);
      if (selected.length === count) break;
    }
    round++;
  }
  return selected;
}

function selectMcqs(items: MCQQuestion[], count: number, presetId: string): MCQQuestion[] {
  const quotas = presetId === "smc"
    ? { 1: 4, 2: 13, 3: 8 }
    : presetId === "round-1"
      ? { 1: 2, 2: 6, 3: 5 }
      : null;
  if (!quotas) return balancedSample(items, count).sort((a, b) => a.difficulty - b.difficulty);

  const selected = ([1, 2, 3] as const).flatMap((difficulty) =>
    balancedSample(
      items.filter((item) => item.difficulty === difficulty),
      Math.min(quotas[difficulty], count)
    )
  );
  if (selected.length < count) {
    const used = new Set(selected.map((item) => item.id));
    selected.push(...balancedSample(items.filter((item) => !used.has(item.id)), count - selected.length));
  }
  return selected.slice(0, count).sort((a, b) => a.difficulty - b.difficulty);
}

export default function MixedMockRunner({ testId }: { testId: string }) {
  const test = getTestById(testId);
  if (!test || !test.hasQuestionBank || testId === "caie9709") notFound();

  const allQuestions = QUESTION_BANKS[testId] ?? [];

  const [examState, setExamState] = useState<ExamState>("briefing");
  const [queue, setQueue] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [gradedResults, setGradedResults] = useState<GradedResult[]>([]);
  const [gradingProgress, setGradingProgress] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const startedAtRef = useRef(0);
  const deadlineAtRef = useRef(0);
  const telemetryRef = useRef<QuestionTelemetryTracker>(createQuestionTelemetry());
  const [startedAtValue, setStartedAtValue] = useState(0);
  const [timeUsedSec, setTimeUsedSec] = useState(0);
  const [behavior, setBehavior] = useState<Record<string, QuestionTelemetrySnapshot>>({});
  const presets = getMockPresets(testId, test.duration);
  const [presetId, setPresetId] = useState(presets[0].id);
  const selectedPreset = presets.find((preset) => preset.id === presetId) ?? presets[0];
  const storageKey = examAttemptKey("mixed", testId);
  const [savedAttempt, setSavedAttempt] = useState<ExamAttemptSnapshot<MixedAttemptPayload> | null>(null);
  const { online } = useExamReliability(examState === "running" || examState === "grading");

  const enterRunningExam = () => {
    setExamState("running");
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
  };

  useEffect(() => {
    const saved = parseExamAttempt(
      window.localStorage.getItem(storageKey),
      { runner: "mixed", testId, scopeId: testId },
      isMixedAttemptPayload
    );
    queueMicrotask(() => setSavedAttempt(saved));
  }, [storageKey, testId]);

  const startExam = () => {
    const mcqs = selectMcqs(
      allQuestions.filter((q): q is MCQQuestion => q.type === "mcq"),
      selectedPreset.mcqCount,
      selectedPreset.id
    );
    const longs = balancedSample(
      allQuestions.filter((q): q is LongQuestion => q.type === "long"),
      selectedPreset.longCount
    );
    const examQ = [...mcqs, ...longs];
    setQueue(examQ);
    setCurrentIdx(0);
    setAnswers(
      examQ.map((q) =>
        q.type === "mcq"
          ? { questionId: q.id, type: "mcq", selected: null }
          : { questionId: q.id, type: "long", works: {}, answerImages: {} }
      )
    );
    setTimeLeft(selectedPreset.durationSec);
    startedAtRef.current = Date.now();
    deadlineAtRef.current = startedAtRef.current + selectedPreset.durationSec * 1000;
    setStartedAtValue(startedAtRef.current);
    telemetryRef.current = createQuestionTelemetry();
    window.localStorage.removeItem(storageKey);
    setSavedAttempt(null);
    enterRunningExam();
  };

  const resumeExam = () => {
    if (!savedAttempt) return;
    const questionMap = new Map(allQuestions.map((question) => [question.id, question]));
    const restoredQueue = savedAttempt.payload.queueIds
      .map((id) => questionMap.get(id))
      .filter((question): question is Question => Boolean(question));
    if (restoredQueue.length !== savedAttempt.payload.queueIds.length) {
      window.localStorage.removeItem(storageKey);
      setSavedAttempt(null);
      return;
    }

    const remaining = remainingAttemptSeconds(savedAttempt.deadlineAt);
    setPresetId(savedAttempt.payload.presetId);
    setQueue(restoredQueue);
    setAnswers(savedAttempt.payload.answers);
    setCurrentIdx(Math.min(savedAttempt.payload.currentIdx, Math.max(0, restoredQueue.length - 1)));
    setTimeLeft(remaining);
    startedAtRef.current = savedAttempt.startedAt;
    deadlineAtRef.current = savedAttempt.deadlineAt;
    setStartedAtValue(savedAttempt.startedAt);
    telemetryRef.current = createQuestionTelemetry();
    enterRunningExam();
  };

  const discardSavedExam = () => {
    window.localStorage.removeItem(storageKey);
    setSavedAttempt(null);
  };

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const formatTime = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
      : `${m}:${String(sec).padStart(2, "0")}`;
  };

  const updateMCQAnswer = (questionId: string, selected: string) => {
    telemetryRef.current.answer(questionId, selected);
    setAnswers((prev) =>
      prev.map((a) => (a.questionId === questionId && a.type === "mcq" ? { ...a, selected } : a))
    );
  };

  const updateLongWork = (questionId: string, label: string, text: string) => {
    setAnswers((prev) =>
      prev.map((a) =>
        a.questionId === questionId && a.type === "long"
          ? { ...a, works: { ...a.works, [label]: text } }
          : a
      )
    );
  };

  const updateLongImages = (questionId: string, label: string, images: AnswerImagesByPart[string]) => {
    setAnswers((prev) => prev.map((answer) =>
      answer.questionId === questionId && answer.type === "long"
        ? { ...answer, answerImages: { ...answer.answerImages, [label]: images } }
        : answer
    ));
  };

  const handleSubmitAll = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    window.localStorage.removeItem(storageKey);
    setSavedAttempt(null);
    setTimeUsedSec(startedAtRef.current ? Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000)) : 0);
    setBehavior(telemetryRef.current.snapshot(queue.map((question) => question.id)));
    setExamState("grading");

    const results: GradedResult[] = [];
    let progress = 0;

    for (const q of queue) {
      const ans = answers.find((a) => a.questionId === q.id);
      if (!ans) continue;

      if (q.type === "mcq" && ans.type === "mcq") {
        const mcq = q as MCQQuestion;
        const score = scoreObjectiveAnswer(mcq, ans.selected ?? undefined);
        const isCorrect = score.earned === score.max;
        const isSmc = testId === "bmo" && selectedPreset.id === "smc";
        results.push({
          questionId: q.id,
          type: "mcq",
          correct: isCorrect,
          earned: isSmc ? (isCorrect ? mcq.marks : ans.selected !== null ? -1 : 0) : score.earned,
          max: score.max,
        });
        progress++;
        setGradingProgress(progress);
      } else if (q.type === "long" && ans.type === "long") {
        const lq = q as LongQuestion;
        try {
          const payload: GradeRequest = {
            questionId: q.id,
            testId: q.testId,
            questionContext: lq.context,
            parts: lq.parts.map((p) => ({
              label: p.label,
              question: p.question,
              marks: p.marks,
              solutionOutline: p.solutionOutline,
              studentWork: ans.works[p.label] ?? "",
              answerImageIds: (ans.answerImages?.[p.label] ?? []).map((image) => image.id),
            })),
            fullSolution: lq.fullSolution,
          };
          const res = await fetch("/api/grade-answer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data: GradeResponse = await res.json();
            results.push({
              questionId: q.id,
              type: "long",
              earned: data.totalEarned,
              max: data.totalMax,
              grading: data,
            });
          } else {
            const error = await res.json().catch(() => null) as { error?: string } | null;
            results.push({
              questionId: q.id,
              type: "long",
              gradingError: error?.error ?? "AI 评分暂不可用，请按标准答案自评。",
            });
          }
        } catch {
          results.push({
            questionId: q.id,
            type: "long",
            gradingError: "AI 评分连接失败，请按标准答案自评。",
          });
        }
        progress++;
        setGradingProgress(progress);
      }
    }

    setGradedResults(results);
    setExamState("results");
  };

  useEffect(() => {
    if (examState === "running" && queue[currentIdx]) telemetryRef.current.visit(queue[currentIdx].id);
  }, [currentIdx, examState, queue]);

  const handleAutoSubmit = useEffectEvent(() => {
    void handleSubmitAll();
  });

  useEffect(() => {
    if (examState !== "running") return;
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadlineAtRef.current - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(timerRef.current!);
        handleAutoSubmit();
      }
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [examState]);

  useEffect(() => {
    if (examState !== "running" || queue.length === 0 || deadlineAtRef.current <= Date.now()) return;
    const snapshot: ExamAttemptSnapshot<MixedAttemptPayload> = {
      version: 2,
      attemptId: createAttemptId(testId, testId, startedAtRef.current),
      runner: "mixed",
      testId,
      scopeId: testId,
      startedAt: startedAtRef.current,
      deadlineAt: deadlineAtRef.current,
      savedAt: Date.now(),
      payload: {
        presetId,
        queueIds: queue.map((question) => question.id),
        currentIdx,
        answers,
      },
    };
    window.localStorage.setItem(storageKey, JSON.stringify(snapshot));
  }, [answers, currentIdx, examState, presetId, queue, storageKey, testId, timeLeft]);

  if (examState === "briefing") {
    return (
      <MockBriefing
        test={test}
        presets={presets}
        selectedPreset={selectedPreset}
        onPresetChange={setPresetId}
        onStart={startExam}
        savedAttempt={savedAttempt}
        onResume={resumeExam}
        onDiscardSaved={discardSavedExam}
      />
    );
  }

  if (examState === "grading") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6">
        <ExamReliabilityStatus online={online} />
        <div className="text-4xl animate-spin">⏳</div>
        <h2 className="text-xl font-bold text-[var(--ink)]">AI 正在评分…</h2>
        <p className="text-sm text-[var(--ink-soft)]">
          已完成 {gradingProgress} / {queue.length} 题
        </p>
        <div className="w-64 h-2 bg-[var(--surface-2)] rounded-full overflow-hidden">
          <div
            className="h-full bg-[var(--indigo)] rounded-full transition-all"
            style={{ width: `${(gradingProgress / Math.max(queue.length, 1)) * 100}%` }}
          />
        </div>
        <p className="text-xs text-[var(--ink-faint)]">系统正在识别手写内容并分步评分，请稍候</p>
      </div>
    );
  }

  if (examState === "results") {
    return (
      <MockResults
        testId={testId}
        presetId={selectedPreset.id}
        queue={queue}
        results={gradedResults}
        answers={answers}
        behavior={behavior}
        startedAt={startedAtValue}
        timeUsedSec={timeUsedSec}
        onRetry={() => setExamState("briefing")}
      />
    );
  }

  // Running exam
  const currentQ = queue[currentIdx];
  const currentAns = answers.find((a) => a.questionId === currentQ?.id);
  const answeredCount = answers.filter(
    (answer) => {
      if (answer.type === "mcq") return answer.selected !== null;
      const question = queue.find((item): item is LongQuestion => item.id === answer.questionId && item.type === "long");
      return question ? isLongAnswerComplete(answer, question) : false;
    }
  ).length;

  const isUrgent = timeLeft < 300;

  return (
    <div className="min-h-screen flex flex-col">
      <ExamReliabilityStatus online={online} />
      {/* Top bar */}
      <div className={`sticky top-16 z-20 border-b px-4 py-3 sm:px-6 flex items-center gap-4 sm:gap-5 ${isUrgent ? "bg-[var(--danger-bg)] border-[color:var(--danger)]/25" : "bg-white border-[var(--border)]"}`}>
        <span className="font-bold text-sm sm:text-base text-[var(--ink-soft)]">{test.abbr} 模拟考试</span>
        <div className="flex-1" />
        <span className="text-sm text-[var(--ink-faint)]">{answeredCount}/{queue.length} 已作答</span>
        <span className={`font-mono font-bold text-xl sm:text-2xl tabular-nums ${isUrgent ? "text-[var(--danger)]" : "text-[var(--ink)]"}`}>
          {formatTime(timeLeft)}
        </span>
        <button
          type="button"
          onClick={handleSubmitAll}
          className="min-h-11 px-4 py-2 rounded-lg bg-[var(--indigo)] text-white text-sm font-medium hover:bg-[var(--indigo-hover)]"
        >
          交卷
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Question nav sidebar */}
        <div className="hidden md:flex flex-col gap-2 overflow-y-auto p-4 border-r border-[var(--border-soft)] w-20 bg-[var(--surface)]">
          {queue.map((q, i) => {
            const ans = answers.find((a) => a.questionId === q.id);
            const done =
              (ans?.type === "mcq" && ans.selected !== null) ||
              (ans?.type === "long" && q.type === "long" && isLongAnswerComplete(ans, q));
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIdx(i)}
                className={`w-10 h-10 rounded text-sm font-medium mx-auto shrink-0 transition ${
                  i === currentIdx
                    ? "bg-[var(--indigo)] text-white"
                    : done
                    ? "bg-[var(--info-bg)] text-[var(--indigo)]"
                    : "bg-white text-[var(--ink-faint)] border border-[var(--border)]"
                }`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>

        {/* Main question area */}
        <div className="flex-1 overflow-y-auto px-5 py-8 sm:px-8 sm:py-10">
          <div className="mx-auto max-w-5xl">
            {currentQ && (
              <>
                {currentQ.type === "mcq" ? (
                  <MockMCQ
                    question={currentQ as MCQQuestion}
                    selected={(currentAns as MCQAnswer)?.selected ?? null}
                    onSelect={(key) => updateMCQAnswer(currentQ.id, key)}
                  />
                ) : (
                  <MockLong
                    question={currentQ as LongQuestion}
                    works={(currentAns as LongAnswer)?.works ?? {}}
                    answerImages={(currentAns as LongAnswer)?.answerImages ?? {}}
                    onWork={(label, text) => updateLongWork(currentQ.id, label, text)}
                    onImages={(label, images) => updateLongImages(currentQ.id, label, images)}
                  />
                )}

                <div className="flex justify-between gap-4 mt-10">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => i - 1)}
                    className="min-h-12 px-5 py-3 rounded-lg border border-[var(--border)] text-base text-[var(--ink-soft)] hover:bg-[var(--surface)] disabled:opacity-40"
                  >
                    ← 上一题
                  </button>
                  {currentIdx < queue.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentIdx((i) => i + 1)}
                      className="min-h-12 px-5 py-3 rounded-lg bg-neutral-800 text-white text-base hover:bg-neutral-700"
                    >
                      下一题 →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSubmitAll}
                      className="min-h-12 px-5 py-3 rounded-lg bg-[var(--indigo)] text-white text-base font-medium hover:bg-[var(--indigo-hover)]"
                    >
                      完成作答，交卷 →
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MockBriefing({
  test,
  presets,
  selectedPreset,
  onPresetChange,
  onStart,
  savedAttempt,
  onResume,
  onDiscardSaved,
}: {
  test: ReturnType<typeof getTestById>;
  presets: MockPreset[];
  selectedPreset: MockPreset;
  onPresetChange: (id: string) => void;
  onStart: () => void;
  savedAttempt: ExamAttemptSnapshot<MixedAttemptPayload> | null;
  onResume: () => void;
  onDiscardSaved: () => void;
}) {
  if (!test) return null;

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
      <Link href={`/tests/${test.id}`} className="text-base text-[var(--ink-soft)] hover:text-[var(--ink)] mb-8 inline-block">
        ← {test.abbr} 备考详情
      </Link>
      <h1 className="text-3xl sm:text-4xl font-bold mt-4 mb-2">{test.abbr} 计时模拟考试</h1>
      <p className="text-[var(--ink-soft)] text-base sm:text-lg mb-10">模拟真实考试环境，完成后 AI 逐题评分</p>

      {savedAttempt && (
        <div className="mb-6 border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="font-medium text-base text-[var(--ink)]">检测到未完成的模拟考试</p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            已保存 {savedAttempt.payload.answers.filter((answer) =>
              answer.type === "mcq"
                ? answer.selected !== null
                : Object.values(answer.works).some((work) => work.trim())
            ).length} / {savedAttempt.payload.queueIds.length} 题，计时仍按原截止时间计算。
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={onResume}
              className="px-4 py-2.5 bg-[var(--indigo)] text-white text-sm font-medium"
            >
              继续考试
            </button>
            <button
              type="button"
              onClick={onDiscardSaved}
              className="px-4 py-2.5 border border-[var(--border)] text-sm text-[var(--ink-soft)]"
            >
              放弃旧进度
            </button>
          </div>
        </div>
      )}

      {presets.length > 1 && (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-2)] p-1 mb-5" role="tablist" aria-label="考试模式">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={preset.id === selectedPreset.id}
              onClick={() => onPresetChange(preset.id)}
              className={`px-4 py-3 text-base font-medium rounded-md transition ${
                preset.id === selectedPreset.id
                  ? "bg-white text-[var(--ink)] shadow-sm"
                  : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--border)] p-6 sm:p-8 space-y-5 mb-8">
        <p className="text-base text-[var(--ink-soft)] leading-relaxed">{selectedPreset.description}</p>
        <div className="flex justify-between gap-6 text-base">
          <span className="text-[var(--ink-soft)]">考试时长</span>
          <span className="font-medium">{Math.round(selectedPreset.durationSec / 60)} 分钟</span>
        </div>
        <div className="flex justify-between gap-6 text-base">
          <span className="text-[var(--ink-soft)]">选择题数量</span>
          <span className="font-medium">{selectedPreset.mcqCount} 题</span>
        </div>
        <div className="flex justify-between gap-6 text-base">
          <span className="text-[var(--ink-soft)]">大题数量</span>
          <span className="font-medium">{selectedPreset.longCount} 题{selectedPreset.longCount > 0 ? "（AI 分步评分）" : ""}</span>
        </div>
        <div className="flex justify-between gap-6 text-base">
          <span className="text-[var(--ink-soft)]">考试模式</span>
          <span className="font-medium">计时、交卷后显示答案</span>
        </div>
      </div>

      <div className="rounded-xl bg-[var(--warning-bg)] border border-[color:var(--warning)]/25 p-5 text-base text-[var(--warning)] mb-6 space-y-2">
        <p className="font-medium">开始前请注意</p>
        <ul className="list-disc ml-5 text-sm leading-6 space-y-0.5">
          <li>考试期间计时不会暂停</li>
          <li>可随时跳题，通过左侧导航栏切换</li>
            <li>非作文大题支持手写后拍照上传，并可补充少量文字</li>
            <li>交卷后系统会先识别手写内容，再按步骤完成 AI 评分</li>
          <li>AI 评分仅供参考，不代表真实考试成绩</li>
        </ul>
      </div>

      <button
        type="button"
        onClick={onStart}
        className="w-full min-h-14 py-4 rounded-xl bg-[var(--indigo)] text-white font-medium text-base hover:bg-[var(--indigo-hover)] transition"
      >
        开始计时考试 →
      </button>
    </div>
  );
}

function MockMCQ({
  question: q,
  selected,
  onSelect,
}: {
  question: MCQQuestion;
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm text-[var(--ink-faint)] mb-3">
        <span>选择题</span>
        <span>·</span>
        <span>{q.marks} 分</span>
        <span className={`ml-1 px-2 py-0.5 rounded-full ${
          q.difficulty === 1 ? "bg-[var(--success-bg)] text-[var(--success)]" :
          q.difficulty === 2 ? "bg-[var(--warning-bg)] text-[var(--warning)]" :
          "bg-[var(--danger-bg)] text-[var(--danger)]"
        }`}>
          {q.difficulty === 1 ? "基础" : q.difficulty === 2 ? "中等" : "挑战"}
        </span>
      </div>

      <MathRenderer text={q.question} className="text-lg sm:text-xl text-[var(--ink)] leading-relaxed" block />

      <div className="space-y-2">
        {q.options.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => onSelect(opt.key)}
            className={`w-full min-h-14 text-left rounded-xl border-2 px-5 py-4 transition flex items-start gap-4 ${
              selected === opt.key
                ? "border-[var(--indigo)] bg-[var(--info-bg)]"
                : "border-[var(--border)] bg-white hover:bg-[var(--surface)]"
            }`}
          >
            <span className="font-bold text-base sm:text-lg shrink-0 w-6">{opt.key}.</span>
            <MathRenderer text={opt.text} className="flex-1 text-base sm:text-lg" />
          </button>
        ))}
      </div>
    </div>
  );
}

function MockLong({
  question: q,
  works,
  answerImages,
  onWork,
  onImages,
}: {
  question: LongQuestion;
  works: Record<string, string>;
  answerImages: AnswerImagesByPart;
  onWork: (label: string, text: string) => void;
  onImages: (label: string, images: AnswerImagesByPart[string]) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-sm text-[var(--ink-faint)] mb-3">
        <span>大题</span>
        <span>·</span>
        <span>共 {q.totalMarks} 分</span>
      </div>

      {q.context && (
        <div className="p-4 bg-[var(--surface)] rounded-lg border border-[var(--border)]">
          <MathRenderer text={q.context} className="text-base text-[var(--ink)]" block />
        </div>
      )}

      <div className="space-y-5">
        {q.parts.map((part) => (
          <div key={part.label} className="space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-semibold">{part.label}</span>
              <span className="text-sm text-[var(--ink-faint)]">[{part.marks} 分]</span>
            </div>
            <MathRenderer text={part.question} className="text-base sm:text-lg text-[var(--ink)] leading-relaxed" block />
            <HandwrittenAnswerInput
              value={works[part.label] ?? ""}
              onChange={(value) => onWork(part.label, value)}
              images={answerImages[part.label] ?? []}
              onImagesChange={(images) => onImages(part.label, images)}
              contextKey={`mock:${q.testId}:${q.id}:${part.label}`}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function MockResults({
  testId,
  presetId,
  queue,
  results,
  answers,
  behavior,
  startedAt,
  timeUsedSec,
  onRetry,
}: {
  testId: string;
  presetId: string;
  queue: Question[];
  results: GradedResult[];
  answers: Answer[];
  behavior: Record<string, QuestionTelemetrySnapshot>;
  startedAt: number;
  timeUsedSec: number;
  onRetry: () => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);

  const scoreBase = presetId === "smc" ? 25 : 0;
  const totalEarned = scoreBase + results.reduce((s, r) => s + (r.earned ?? 0), 0);
  const totalMax = scoreBase + results.reduce((s, r) => s + (r.max ?? 0), 0);
  const pendingLongCount = results.filter((r) => r.type === "long" && r.gradingError).length;
  const reviewRecommendedLongCount = results.filter(
    (result) => result.grading?.assessment.reviewStatus === "review-recommended"
  ).length;
  const mcqCorrect = results.filter((r) => r.type === "mcq" && r.correct).length;
  const mcqTotal = results.filter((r) => r.type === "mcq").length;
  const pct = totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 0;

  // Save to DB silently on mount (best-effort)
  useEffect(() => {
    const payload = {
      testId,
      mode: "mock",
      presetId,
      startedAt: startedAt ? new Date(startedAt).toISOString() : undefined,
      timeUsedSec,
      clientMeta: { schemaVersion: 1, viewport: `${window.innerWidth}x${window.innerHeight}`, locale: navigator.language },
      totalEarned,
      totalMax,
      answers: results.map((r) => {
        const ans = answers.find((a) => a.questionId === r.questionId);
        return {
          questionId: r.questionId,
          type: r.type,
          selected: ans?.type === "mcq" ? ans.selected ?? undefined : undefined,
          work: ans?.type === "long" ? {
            ...ans.works,
            __answerImageIds: JSON.stringify(Object.fromEntries(
              Object.entries(ans.answerImages ?? {}).map(([label, images]) => [label, images.map((image) => image.id)]),
            )),
          } : undefined,
          earned: r.earned ?? 0,
          max: r.max ?? 0,
          feedback: r.grading?.perPart.map((part) => ({
            ...part,
            assessment: r.grading?.assessment,
          })) ?? undefined,
          ...behavior[r.questionId],
        };
      }),
    };
    void persistExamSession(payload).then((id) => setSavedSessionId(id));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="text-center mb-10">
        <div className="text-5xl mb-4">
          {pct >= 80 ? "🏆" : pct >= 60 ? "🎯" : "📚"}
        </div>
        <h1 className="text-2xl font-bold mb-2">考试完成！</h1>
        <div className="text-5xl font-bold text-[var(--indigo)] mt-4">{totalEarned}<span className="text-2xl text-[var(--ink-faint)]">/{totalMax}</span></div>
        <div className="text-[var(--ink-soft)] text-sm mt-1">{pct}%</div>
        <div className="mt-3 text-sm text-[var(--ink-soft)]">
          选择题 {mcqCorrect}/{mcqTotal} 正确
        </div>
        {pendingLongCount > 0 && (
          <div className="mt-2 text-sm text-[var(--warning)]">
            {pendingLongCount} 道书面题待自评，暂未计入总分
          </div>
        )}
        {reviewRecommendedLongCount > 0 && (
          <div className="mt-2 text-sm text-[var(--warning)]">
            {reviewRecommendedLongCount} 道书面题已自动裁决，仍建议对照评分标准复核
          </div>
        )}
      </div>

      <h2 className="font-bold text-[var(--ink)] mb-4">逐题详情</h2>
      <div className="space-y-3">
        {queue.map((q, i) => {
          const result = results.find((r) => r.questionId === q.id);
          const isExpanded = expandedId === q.id;
          const mcqQ = q.type === "mcq" ? (q as MCQQuestion) : null;
          const longQ = q.type === "long" ? (q as LongQuestion) : null;
          const ans = answers.find((a) => a.questionId === q.id);

          return (
            <div key={q.id} className="rounded-xl border border-[var(--border)] overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : q.id)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[var(--surface)]"
              >
                <span className="text-xs text-[var(--ink-faint)] w-5 shrink-0">Q{i + 1}</span>
                <span className="text-xs text-[var(--ink-soft)] shrink-0">
                  {q.type === "mcq" ? "选择" : "大题"}
                </span>
                <span className={`ml-auto text-sm font-bold ${
                  result?.type === "mcq"
                    ? result.correct ? "text-[var(--success)]" : "text-[var(--danger)]"
                    : (result?.earned ?? 0) >= (result?.max ?? 1) * 0.6 ? "text-[var(--success)]" : "text-[var(--warning)]"
                }`}>
                  {result?.gradingError ? "待自评" : `${result?.earned ?? 0}/${result?.max ?? 0}`}
                </span>
                <span className="text-[var(--ink-faint)] text-xs ml-2">{isExpanded ? "▲" : "▼"}</span>
              </button>

              {isExpanded && (
                <div className="border-t border-[var(--border-soft)] p-4 bg-[var(--surface)] space-y-4">
                  {mcqQ && (
                    <>
                      <MathRenderer text={mcqQ.question} className="text-sm text-[var(--ink)]" block />
                      <div className="space-y-1">
                        {mcqQ.options.map((opt) => {
                          const myAns = (ans as MCQAnswer)?.selected;
                          let cls = "border-[var(--border)] text-[var(--ink-soft)]";
                          if (opt.key === mcqQ.answer) cls = "border-[color:var(--success)]/50 bg-[var(--success-bg)] text-[var(--success)]";
                          else if (opt.key === myAns) cls = "border-[color:var(--danger)]/40 bg-[var(--danger-bg)] text-[var(--danger)]";
                          return (
                            <div key={opt.key} className={`flex gap-2 text-xs rounded-lg border px-3 py-1.5 ${cls}`}>
                              <span className="font-bold">{opt.key}.</span>
                              <MathRenderer text={opt.text} />
                            </div>
                          );
                        })}
                      </div>
                      <div className="text-xs text-[var(--ink-soft)] bg-white rounded-lg p-3 border border-[var(--border)]">
                        <span className="font-medium">解题过程：</span>
                        <MathRenderer text={mcqQ.solution} className="mt-1" block />
                      </div>
                    </>
                  )}

                  {longQ && result?.grading && (
                    <div className="space-y-3">
                      <GradingTrustPanel assessment={result.grading.assessment} compact />
                      <HandwritingRecognitionNote review={result.grading.imageReview} compact />
                      {result.grading.perPart.map((p) => (
                        <div key={p.label} className="bg-white rounded-lg border border-[var(--border)] p-3">
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span>{p.label}</span>
                            <span className={p.earned === p.max ? "text-[var(--success)]" : "text-[var(--warning)]"}>
                              {p.earned}/{p.max}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--ink-soft)]">{p.feedback}</p>
                          {p.evidence.length > 0 && (
                            <ul className="mt-2 space-y-1">
                              {p.evidence.map((item, evidenceIndex) => (
                                <li key={`${item.criterion}-${evidenceIndex}`} className="text-xs text-[var(--ink-soft)]">
                                  <span className="font-semibold">{item.marksAwarded} 分 · {item.criterion}</span>
                                  {item.quote && <span>：“{item.quote}”</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                      <div className="bg-white rounded-lg border border-[var(--border)] p-3">
                        <p className="text-xs font-medium text-[var(--ink)] mb-1">总评</p>
                        <p className="text-xs text-[var(--ink-soft)]">{result.grading.overallFeedback}</p>
                      </div>
                      <details>
                        <summary className="text-xs text-[var(--indigo)] cursor-pointer">查看标准答案</summary>
                        <div className="mt-2 text-xs bg-white rounded-lg border border-[var(--border)] p-3">
                          <MathRenderer text={longQ.fullSolution} block />
                        </div>
                      </details>
                    </div>
                  )}
                  {longQ && result?.gradingError && (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-[color:var(--warning)]/25 bg-[var(--warning-bg)] p-3 text-xs text-[var(--warning)]">
                        {result.gradingError} 本题未按 0 分处理，也未计入总分。
                      </div>
                      <details>
                        <summary className="text-xs text-[var(--indigo)] cursor-pointer">展开评分要点与标准答案自评</summary>
                        <div className="mt-2 space-y-3">
                          {longQ.parts.map((part) => (
                            <div key={part.label} className="bg-white rounded-lg border border-[var(--border)] p-3">
                              <div className="flex justify-between text-xs font-semibold mb-1">
                                <span>{part.label}</span>
                                <span>{part.marks} 分</span>
                              </div>
                              <MathRenderer text={part.solutionOutline} className="text-xs text-[var(--ink-soft)]" block />
                            </div>
                          ))}
                          <div className="text-xs bg-white rounded-lg border border-[var(--border)] p-3">
                            <MathRenderer text={longQ.fullSolution} block />
                          </div>
                        </div>
                      </details>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {savedSessionId && (
          <Link
            href={`/tests/${testId}/history/${savedSessionId}`}
            className="px-6 py-3 rounded-xl border border-[var(--indigo)] font-medium text-[var(--indigo)] text-center"
          >
            查看完整报告
          </Link>
        )}
        <button type="button" onClick={onRetry} className="px-6 py-3 rounded-xl bg-[var(--indigo)] text-white font-medium hover:bg-[var(--indigo-hover)]">
          再考一次
        </button>
        <Link
          href={`/tests/${testId}/practice`}
          className="px-6 py-3 rounded-xl border border-[var(--border)] font-medium hover:bg-[var(--surface)] text-center"
        >
          专项练习
        </Link>
        <Link
          href={`/tests/${testId}`}
          className="px-6 py-3 rounded-xl border border-[var(--border)] font-medium hover:bg-[var(--surface)] text-center"
        >
          返回详情
        </Link>
      </div>
    </div>
  );
}
