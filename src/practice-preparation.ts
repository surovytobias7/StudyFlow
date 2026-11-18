import type { Store } from "./database.js";
import type { Quizzes } from "./quiz-service.js";

// One low-priority request at a time, sharing the authenticated connection.
// Foreground work cancels it and waits for cancellation before using that connection.
export class PracticePreparation {
  private enabled = false;
  private holds = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private queue: string[] = [];
  private failed = new Map<string, string>();
  private running?: {
    lessonId: string;
    cancelled: boolean;
    retryOnCancel: boolean;
    done: Promise<void>;
  };
  constructor(
    private store: Store,
    private quizzes: Quizzes,
    private cancel: () => void,
    private available: () => boolean,
  ) {}
  enable() {
    this.enabled = true;
    this.refresh();
  }
  refresh() {
    if (!this.enabled) return;
    const snapshot = this.store.snapshot();
    const lessons = snapshot.lessons.filter((l) => l.status !== "completed");
    this.queue = lessons
      .sort(
        (a, b) =>
          Number(b.id === snapshot.course?.activeLessonId) -
          Number(a.id === snapshot.course?.activeLessonId),
      )
      .map((l) => l.id);
    this.schedule();
  }
  private schedule() {
    if (
      !this.enabled ||
      this.holds ||
      this.running ||
      this.timer ||
      !this.queue.length ||
      !this.available()
    )
      return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.start();
    }, 500);
    this.timer.unref?.();
  }
  private start() {
    if (!this.enabled || this.holds || this.running || !this.available())
      return;
    const lessonId = this.queue.shift();
    if (!lessonId) return;
    const task = {
      lessonId,
      cancelled: false,
      retryOnCancel: true,
      done: Promise.resolve(),
    };
    this.running = task;
    task.done = (async () => {
      let key = "";
      try {
        key = await this.quizzes.preparationKey(lessonId);
        if (task.cancelled || this.failed.get(lessonId) === key) return;
        await this.quizzes.prepare(
          lessonId,
          () => !task.cancelled && this.enabled,
        );
      } catch {
        // Never surface a speculative task's errors as a failed chat or retry
        // an unavailable account continuously. Explicit practice can still retry.
        if (!task.cancelled || !task.retryOnCancel)
          this.failed.set(lessonId, key);
      } finally {
        if (
          task.cancelled &&
          task.retryOnCancel &&
          this.enabled &&
          !this.queue.includes(lessonId)
        )
          this.queue.unshift(lessonId);
        this.running = undefined;
        this.schedule();
      }
    })();
  }
  async pause(joinLesson?: string) {
    this.holds++;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    const task = this.running;
    if (!task) return;
    if (task.lessonId !== joinLesson) {
      task.cancelled = true;
      this.cancel();
    }
    await task.done;
    if (joinLesson === task.lessonId && task.cancelled)
      throw new Error("Practice preparation cancelled.");
  }
  cancelCurrent() {
    if (this.running) {
      this.running.cancelled = true;
      this.running.retryOnCancel = false;
      this.cancel();
    }
  }
  resume() {
    this.holds = Math.max(0, this.holds - 1);
    this.schedule();
  }
  async stop() {
    this.enabled = false;
    this.queue = [];
    await this.pause();
  }
  isPreparing(lessonId: string) {
    return this.running?.lessonId === lessonId;
  }
}
