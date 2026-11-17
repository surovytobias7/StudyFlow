import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { localizeMessage } from "../src/localization";
import {
  codeExplanationRequest,
  maxChatQuestionLength,
  maxExplanationCodeLength,
  type ExplanationLevel,
} from "../src/code-explanation";

export function CodeExplanationDialog({
  initialCode,
  sk,
  onClose,
  onExplain,
  onImport,
}: {
  initialCode: string;
  sk: boolean;
  onClose: () => void;
  onExplain: (request: string) => void;
  onImport: () => Promise<{ name: string; text: string } | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const codeInput = useRef<HTMLTextAreaElement>(null);
  const [code, setCode] = useState(initialCode);
  const [level, setLevel] = useState<ExplanationLevel>("beginner");
  const [focus, setFocus] = useState("");
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [fileError, setFileError] = useState("");
  const t = (en: string, slovak: string) => (sk ? slovak : en);
  const request = codeExplanationRequest(code, level, focus, sk, fileName);
  const tooLong =
    code.length > maxExplanationCodeLength ||
    request.length > maxChatQuestionLength;
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.showModal();
    // React autofocus runs before the native dialog is open. Focus only once
    // it is visible, regardless of whether the file button precedes the input.
    codeInput.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="conversation-dialog code-explanation-dialog"
      aria-labelledby="code-explanation-title"
      aria-describedby="code-explanation-description"
      onCancel={(event) => {
        if (importing) event.preventDefault();
        else onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!importing && code.trim() && !tooLong) onExplain(request);
        }}
      >
        <h2 id="code-explanation-title">
          {t("Explain code", "Vysvetliť kód")}
        </h2>
        <p id="code-explanation-description" className="muted">
          {t(
            "Understand the purpose, logical blocks and how they connect. Then follow one example with concrete values. Your code is analyzed, not executed.",
            "Pochop účel, logické časti a ich prepojenie. Potom prejdi konkrétny príklad s hodnotami premenných. Kód sa iba rozoberá, nespúšťa sa.",
          )}
        </p>
        <button
          type="button"
          className="secondary code-file-import"
          disabled={importing}
          onClick={async () => {
            setImporting(true);
            setFileError("");
            try {
              const file = await onImport();
              if (file) {
                setCode(file.text);
                setFileName(file.name);
              }
            } catch (error) {
              setFileError(
                localizeMessage(
                  error instanceof Error ? error.message : String(error),
                  sk ? "sk" : "en",
                ),
              );
            } finally {
              setImporting(false);
            }
          }}
        >
          <Upload size={15} aria-hidden="true" />
          {importing
            ? t("Loading…", "Načítavam…")
            : t(
                "Choose file (.cs, .txt, .md)",
                "Vybrať súbor (.cs, .txt, .md)",
              )}
        </button>
        {fileName && <small className="code-file-name">{fileName}</small>}
        {fileError && (
          <p className="warning" role="alert">
            {fileError}
          </p>
        )}
        <label htmlFor="explanation-code">
          {t("Code to explain", "Kód na vysvetlenie")}
        </label>
        <textarea
          id="explanation-code"
          ref={codeInput}
          required
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          rows={10}
          value={code}
          disabled={importing}
          aria-describedby="explanation-code-limit"
          aria-invalid={tooLong}
          onChange={(event) => setCode(event.target.value)}
          placeholder={t(
            "Paste code in any programming language…",
            "Vlož kód v ľubovoľnom programovacom jazyku…",
          )}
        />
        <small
          id="explanation-code-limit"
          className={tooLong ? "warning" : "muted"}
        >
          {code.length.toLocaleString(sk ? "sk" : "en")} /{" "}
          {maxExplanationCodeLength.toLocaleString(sk ? "sk" : "en")}{" "}
          {t("characters", "znakov")}
          {tooLong &&
            t(
              " — select a shorter, complete function or block.",
              " — vyber kratšiu, ucelenú funkciu alebo blok.",
            )}
        </small>
        <label htmlFor="explanation-level">
          {t("Explanation level", "Úroveň vysvetlenia")}
        </label>
        <select
          id="explanation-level"
          value={level}
          onChange={(event) => setLevel(event.target.value as ExplanationLevel)}
        >
          <option value="beginner">
            {t(
              "Beginner — explain the basics",
              "Začiatočník — vysvetli aj základy",
            )}
          </option>
          <option value="standard">
            {t(
              "Standard — I know basic syntax",
              "Bežná — základy syntaxe poznám",
            )}
          </option>
          <option value="detailed">
            {t(
              "Detailed — include deeper context",
              "Podrobná — aj širšie súvislosti",
            )}
          </option>
        </select>
        <label htmlFor="explanation-focus">
          {t("What is unclear? (optional)", "Čo ti nie je jasné? (nepovinné)")}
        </label>
        <input
          id="explanation-focus"
          maxLength={300}
          value={focus}
          onChange={(event) => setFocus(event.target.value)}
          placeholder={t(
            "For example: recursion or how the loop changes the result",
            "Napríklad: rekurzia alebo ako cyklus mení výsledok",
          )}
        />
        <div className="row">
          <button
            type="button"
            className="secondary"
            disabled={importing}
            onClick={onClose}
          >
            {t("Cancel", "Zrušiť")}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={importing || !code.trim() || tooLong}
          >
            {t("Explain code", "Vysvetliť kód")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
