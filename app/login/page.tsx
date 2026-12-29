"use client";
import { useTranslation, LanguagePicker } from '@/components/Language';



import { NooklieCloud } from "@/components/NooklieCloud";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { nookroomLoginDestination } from "@/lib/community/nookroom";
import AuthorInvitation from "@/components/AuthorInvitation";
import PersonalReprimands from "@/components/PersonalReprimands";
import { reprimandPath, type PersonalReprimand } from "@/lib/moderation/reprimands";

export default function LoginPage() {
  const t = useTranslation();
  const router = useRouter();
  const [invitedBy, setInvitedBy] = useState("");
  const [roomDestination, setRoomDestination] = useState<string | null>(null);
  const [returnToReprimands, setReturnToReprimands] = useState(false);
  const [restrictedCases, setRestrictedCases] = useState<PersonalReprimand[]>([]);
  const [mode, setMode] = useState<"login" | "signup" | "recover">("signup");

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const author = query.get("convite") || "";
    const destination = nookroomLoginDestination(query.get("next"));
    const reprimands = query.has("repreensoes");
    const timer = window.setTimeout(() => {
      if (destination) setRoomDestination(destination);
      if (reprimands) setReturnToReprimands(true);
      if (destination || reprimands || query.has("entrar")) setMode("login");
      if (/^[a-z0-9_]{3,30}$/.test(author)) setInvitedBy(author);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [authenticatorRequired, setAuthenticatorRequired] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [officialSignupCode, setOfficialSignupCode] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [recoveryKeyWasRotated, setRecoveryKeyWasRotated] = useState(false);

  async function handleSignup(event: React.FormEvent) {
    event.preventDefault();

    setError("");

    if (password !== confirmPassword) {
      setError(t("As senhas não coincidem."));
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username,
          password,
          officialSignupCode,
          invitedBy: invitedBy || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || t("Não foi possível criar a conta."));
        return;
      }

      setRecoveryKey(data.recoveryKey);
    } catch {
      setError(t("Não foi possível conectar ao Nooklie."));
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();

    setError("");
    setRestrictedCases([]);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username,
          password,
          authenticatorCode,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.requiresAuthenticator) setAuthenticatorRequired(true);
        if (Array.isArray(data.reprimands)) setRestrictedCases(data.reprimands);
        setError(data.error || t("Username ou senha incorretos."));
        return;
      }

      // Load a new document so the app starts with the new session cookie.
      const destination = invitedBy ? `/convite/${invitedBy}?boasvindas=1` : roomDestination ?? "/inicio";
      window.location.replace(returnToReprimands ? reprimandPath : destination);
    } catch {
      setError(t("Não foi possível conectar ao Nooklie."));
    } finally {
      setLoading(false);
    }
  }

  async function appealRestriction(id: string, reason: string) {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, appeal: { id, reason } }),
    });
    if (!response.ok) throw Error((await response.json()).error);
  }

  async function handleRecovery(event: React.FormEvent) {
    event.preventDefault();

    setError("");

    const form = event.currentTarget as HTMLFormElement;
    const formData = new FormData(form);

    const recoveryKeyValue = formData.get("recoveryKey");
    const newPassword = formData.get("newPassword");
    const confirmNewPassword = formData.get("confirmNewPassword");

    if (newPassword !== confirmNewPassword) {
      setError(t("As senhas não coincidem."));
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/recover", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username,
          recoveryKey: recoveryKeyValue,
          newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(
          data.error || t("Não foi possível recuperar sua conta.")
        );
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setRecoveryKey(data.recoveryKey);
      setRecoveryKeyWasRotated(true);
    } catch {
      setError(t("Não foi possível conectar ao Nooklie."));
    } finally {
      setLoading(false);
    }
  }

  if (recoveryKey) {
    const returnToLogin = Boolean(recoveryKeyWasRotated || invitedBy || roomDestination);
    return (
      <main className="min-h-screen bg-[#100b12] px-5 py-10 text-white">
        <div className="mx-auto flex max-w-md justify-end"><LanguagePicker /></div>
        <div className="mx-auto flex min-h-[90vh] max-w-md items-center justify-center">
          <section className="w-full rounded-3xl border border-white/10 bg-[#191219] p-7 shadow-2xl">
            <div className="mb-8 text-center">
              <CloudLogo />

              <h1 className="mt-4 text-2xl font-black">
                {recoveryKeyWasRotated ? t("Sua chave foi renovada") : t("Sua conta foi criada")}
              </h1>

              <p className="mt-2 text-sm leading-6 text-white/45">
                {recoveryKeyWasRotated ? t("Guarde esta nova chave; a anterior não funciona mais.") : t("Antes de continuar, guarde sua chave de recuperação.")}
              </p>
            </div>

            <div className="rounded-2xl border border-ui-accent/20 bg-[#100b12] p-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-ui-accent">
                {t("Chave de recuperação")}
              </p>

              <p className="break-all font-mono text-sm leading-6 text-white/80">
                {recoveryKey}
              </p>
            </div>

            <p className="mt-4 text-xs leading-5 text-white/35">
              {t("Essa chave é necessária caso você esqueça sua senha. O Nooklie não envia essa chave por e-mail.")}
            </p>

            <button
              onClick={() => {
                if (returnToLogin) {
                  setRecoveryKey("");
                  setRecoveryKeyWasRotated(false);
                  setMode("login");
                } else {
                  router.push("/");
                }
              }}
              className="mt-7 w-full rounded-full bg-ui-action px-6 py-3.5 font-bold text-ui-on-action transition hover:brightness-110"
            >
              {returnToLogin ? t("Ir para o login") : t("Continuar para o Nooklie")}
            </button>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#100b12] px-5 py-10 text-white">
        <div className="mx-auto flex max-w-md justify-end"><LanguagePicker /></div>
      <div className="mx-auto flex min-h-[90vh] max-w-md items-center justify-center">
        <section className="w-full rounded-3xl border border-white/10 bg-[#191219] p-7 shadow-2xl">
          <div className="text-center">
            <button
              onClick={() => router.push("/")}
              className="inline-flex flex-col items-center"
            >
              <CloudLogo />

              <span className="mt-1 text-2xl font-black tracking-[0.18em] text-ui-accent font-nooklie-logo">
                NOOKLIE
              </span>
            </button>

            {invitedBy && <AuthorInvitation username={invitedBy} compact />}

            <h1 className="mt-8 text-2xl font-black">
              {mode === "signup"
                ? t("Crie sua conta")
                : mode === "login"
                  ? t("Bem-vindo de volta")
                  : t("Recupere sua conta")}
            </h1>

            <p className="mt-2 text-sm text-white/40">
              {mode === "signup"
                ? t("Entre no Nooklie usando apenas um username e uma senha.")
                : mode === "login"
                  ? t("Entre na sua conta do Nooklie.")
                  : t("Use sua chave de recuperação para criar uma nova senha.")}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-3 rounded-full bg-[#100b12] p-1">
            <button
              onClick={() => {
                setMode("signup");
                setRestrictedCases([]);
                setError("");
              }}
              className={`rounded-full py-2.5 text-xs font-semibold transition ${
                mode === "signup"
                  ? "bg-ui-action text-ui-on-action"
                  : "text-white/45"
              }`}
            >
              {t("Criar conta")}
            </button>

            <button
              onClick={() => {
                setMode("login");
                setRestrictedCases([]);
                setError("");
              }}
              className={`rounded-full py-2.5 text-xs font-semibold transition ${
                mode === "login"
                  ? "bg-ui-action text-ui-on-action"
                  : "text-white/45"
              }`}
            >
              {t("Entrar")}
            </button>

            <button
              onClick={() => {
                setMode("recover");
                setRestrictedCases([]);
                setError("");
              }}
              className={`rounded-full py-2.5 text-xs font-semibold transition ${
                mode === "recover"
                  ? "bg-ui-action text-ui-on-action"
                  : "text-white/45"
              }`}
            >
              {t("Recuperar")}
            </button>
          </div>

          <form
            onSubmit={
              mode === "signup"
                ? handleSignup
                : mode === "login"
                  ? handleLogin
                  : handleRecovery
            }
            className="mt-7 space-y-5"
          >
            <div>
              <label className="mb-2 block text-sm font-semibold">
                {t("Username")}
              </label>

              <input
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value);
                  setRestrictedCases([]);
                }}
                placeholder={t("seu_username")}
                autoComplete="username"
                maxLength={30}
                required
                className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-ui-accent/50"
              />

              {mode === "signup" && (
                <p className="mt-2 text-xs text-white/30">
                  {t("3–30 caracteres. Use apenas letras, números e _.")}
                </p>
              )}
            </div>

            {mode === "signup" &&
              username.trim().toLowerCase() === "nooklie" && (
                <div>
                  <label className="mb-2 block text-sm font-semibold">
                    {t("Código da conta oficial")}
                  </label>
                  <input
                    type="password"
                    value={officialSignupCode}
                    onChange={(event) => setOfficialSignupCode(event.target.value)}
                    autoComplete="off"
                    required
                    className="w-full rounded-2xl border border-ui-accent/30 bg-[#100b12] px-4 py-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-ui-accent/60"
                  />
                  <p className="mt-2 text-xs leading-5 text-white/40">
                    {t("Esse código de uso único confirma que você está criando a conta oficial do Nooklie.")}
                  </p>
                </div>
              )}

            {mode !== "recover" && (
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  {t("Senha")}
                </label>

                <input
                  type="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setAuthenticatorRequired(false);
                    setAuthenticatorCode("");
                    setRestrictedCases([]);
                  }}
                  placeholder={t("Sua senha")}
                  autoComplete={
                    mode === "signup"
                      ? "new-password"
                      : "current-password"
                  }
                  minLength={8}
                  required
                  className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-ui-accent/50"
                />

                {mode === "signup" && (
                  <p className="mt-2 text-xs text-white/30">
                    {t("A senha precisa ter pelo menos 8 caracteres.")}
                  </p>
                )}
              </div>
            )}

            {mode === "login" && authenticatorRequired && (
              <label className="grid gap-2 text-sm font-semibold">
                {t("Código do autenticador")}
                <input
                  className="rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3.5"
                  value={authenticatorCode}
                  onChange={event => setAuthenticatorCode(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  required
                  autoFocus
                />
              </label>
            )}

            {mode === "signup" && (
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  {t("Confirmar senha")}
                </label>

                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  placeholder={t("Digite a senha novamente")}
                  autoComplete="new-password"
                  required
                  className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-ui-accent/50"
                />
              </div>
            )}

            {mode === "recover" && (
              <>
                <div>
                  <label className="mb-2 block text-sm font-semibold">
                    {t("Chave de recuperação")}
                  </label>

                  <input
                    name="recoveryKey"
                    type="text"
                    placeholder={t("Cole sua chave de recuperação")}
                    required
                    className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-ui-accent/50"
                  />

                  <p className="mt-2 text-xs leading-5 text-white/30">
                    {t("Use a chave que recebeu quando criou sua conta.")}
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold">
                    {t("Nova senha")}
                  </label>

                  <input
                    name="newPassword"
                    type="password"
                    placeholder={t("Sua nova senha")}
                    minLength={8}
                    required
                    className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-ui-accent/50"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold">
                    {t("Confirmar nova senha")}
                  </label>

                  <input
                    name="confirmNewPassword"
                    type="password"
                    placeholder={t("Digite a nova senha novamente")}
                    minLength={8}
                    required
                    className="w-full rounded-2xl border border-white/10 bg-[#100b12] px-4 py-3.5 text-sm outline-none transition placeholder:text-white/25 focus:border-ui-accent/50"
                  />
                </div>
              </>
            )}

            {error && (
              <div className="rounded-2xl border border-red-400/20 bg-red-400/5 px-4 py-3 text-sm leading-5 text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-ui-action px-6 py-3.5 font-bold text-ui-on-action transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? t("Aguarde...")
                : mode === "signup"
                  ? t("Criar minha conta")
                  : mode === "login"
                    ? t("Entrar")
                    : t("Alterar minha senha")}
            </button>
          </form>
          {mode === "login" && restrictedCases.length > 0 && <section className="mt-6" aria-label={t("Medidas da moderação")}>
            <PersonalReprimands cases={restrictedCases} onAppeal={appealRestriction} />
          </section>}

          <div className="mt-7 border-t border-white/5 pt-5 text-center">
            <p className="text-xs leading-5 text-white/25">
              {t("Seu cadastro utiliza username e senha. Não pedimos e-mail, nome real ou telefone.")}
            </p>
            <Link href="/politicas" className="mt-2 inline-block min-h-11 rounded-lg px-3 py-3 text-sm text-ui-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ui-accent">{t("Políticas do Nooklie")}</Link>
          </div>
        </section>
      </div>
    </main>
  );
}

function CloudLogo() {
  return (
    <NooklieCloud width="72" height="42" aria-label="Logo Nooklie" className="nooklie-brand-mark" />
  );
}
