import { QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { createRef, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Toolbar } from "@/components/common/app-shell/toolbar";
import { ApiError } from "@/lib/api/errors";
import { refreshSessionAs, type Session, SESSION_KEY } from "@/lib/api/session";
import { FRONT_PAGE_HREF, isAuthPath, LOGIN_HREF, SAVED_PLANS_HREF, SIGNUP_HREF } from "@/lib/view-state/urls";
import {
  afterLoginHref,
  DEMO_VERSION_LABEL,
  fieldErrorsOf,
  firstFailingField,
  logoutHref,
  LOGIN_LEAD,
  LOGIN_TITLE,
  postDemo,
  postLogin,
  postLogout,
  postSignup,
  runDemo,
  runLogin,
  runLogout,
  runSignup,
  SIGNUP_TITLE,
  type SignupForm,
  USERNAME_HINT,
} from "@/modules/auth/api";
import {
  AuthGuard,
  followGuard,
  followGuardAfterLogout,
  guardDecision,
  LEAVE_HOLD_MS,
  leaveTo,
} from "@/modules/auth/auth-guard";
import {
  DEMO_VERSION_BUSY_REASON,
  DemoVersionButton,
  DemoVersionButtonView,
  pressDemoVersion,
} from "@/modules/auth/demo-version-button";
import { afterFailedLogin, focusAfterFailedLogin, LoginCard, type LoginFormState } from "@/modules/auth/login-page";
import { PasswordInput } from "@/modules/auth/password-input";
import { focusField, SignupCard, type SignupFieldRefs } from "@/modules/auth/signup-page";
import { avatarInitials, logOutAndLeave, UserMenu } from "@/modules/auth/user-menu";
import { SessionExpiry } from "@/lib/api/session-expiry";

// Story 9.1: Create account (FR-39, UX-DR53). Story 9.2: Log in, Log out and the page guard (FR-40).
// Story 9.3: the avatar user menu (UX-DR4) and the return to the open page after Log in (FR-40).

// The guard, Log out and the toolbar read the path and the session through hooks; these stand in.
const nav = vi.hoisted(() => ({
  pathname: "/plans",
  session: { isPending: false, data: undefined as unknown },
  replace: vi.fn(),
  push: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ replace: nav.replace, push: nav.push }),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/lib/api/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/session")>()),
  useSession: () => nav.session,
}));

afterEach(() => {
  nav.pathname = "/plans";
  nav.session = { isPending: false, data: undefined };
  nav.replace.mockReset();
  nav.push.mockReset();
});

const html = renderToStaticMarkup;
const FORM: SignupForm = { username: "Kari7", password: "secret", password_repeat: "secret" };
// Server copy (AD-18); the frontend adds none, it shows the message it is sent.
const ACCOUNT_LIMIT = "The demo has reached its account limit. Use Demo version instead.";
const LOGIN_LOCKED = "Too many failed logins for this username. Wait a minute and try again.";
const TAKEN = "That username is taken. Try another.";
const MISMATCH = "The passwords don’t match.";

function validationError(details: { field: string; message: string }[]): ApiError {
  return new ApiError(422, "validation_failed", details[0].message, details);
}

function inputTag(markup: string, name: string): string {
  const match = markup.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`));
  expect(match, `input ${name}`).not.toBeNull();
  return match![0];
}

describe("fr39 auth urls", () => {
  it("fr39_signup_and_login_are_auth_paths", () => {
    expect(SIGNUP_HREF).toBe("/signup");
    expect(LOGIN_HREF).toBe("/login");
    expect(isAuthPath("/signup")).toBe(true);
    expect(isAuthPath("/signup/")).toBe(true);
    expect(isAuthPath("/login")).toBe(true);
    expect(isAuthPath("/plans")).toBe(false);
    expect(isAuthPath("/")).toBe(false);
    expect(isAuthPath("/signup/x")).toBe(false);
  });
});

describe("fr39 create account card", () => {
  it("fr39_card_shows_title_fields_hint_submit_and_login_link", () => {
    const markup = html(<SignupCard values={FORM} errors={{}} passwordShown={false} />);
    expect(markup).toContain("max-w-[380px]");
    expect(markup).toContain(`<h1`);
    expect(markup.match(new RegExp(SIGNUP_TITLE, "g"))).toHaveLength(2); // title and submit
    expect(USERNAME_HINT).toBe("Letters and numbers. Must not be taken.");
    expect(markup).toContain(USERNAME_HINT);
    expect(markup).toContain(">Username</label>");
    expect(markup).toContain(">Password</label>");
    expect(markup).toContain(">Repeat password</label>");
    expect(markup).toMatch(/<button[^>]*type="submit"[^>]*w-full/);
    expect(markup).toContain(`href="${LOGIN_HREF}"`);
    expect(markup).toContain(">Log in</a>");
    expect(markup).toContain(">Show</button>");
    expect(markup).toMatch(/<form noValidate/i);
    for (const name of ["username", "password", "password_repeat"]) {
      expect(inputTag(markup, name)).not.toContain("aria-invalid");
    }
  });

  it("fr39_field_errors_render_as_input_error_with_aria_invalid", () => {
    const errors = { username: TAKEN, password_repeat: MISMATCH };
    const markup = html(<SignupCard values={FORM} errors={errors} passwordShown={false} />);

    const username = inputTag(markup, "username");
    expect(username).toContain('aria-invalid="true"');
    const describedBy = username.match(/aria-describedby="([^"]+)"/)![1].split(" ");
    expect(describedBy).toHaveLength(2); // the hint and the error
    const errorId = describedBy[1];
    expect(markup).toContain(`<p id="${errorId}"`);
    expect(markup).toContain(TAKEN);
    // Each of the three fields has its live error slot; two hold a sentence, Password's is empty.
    expect(markup.match(/<div aria-live="polite"[^>]*data-input-error-slot=""/g)).toHaveLength(3);
    expect(markup).toMatch(new RegExp(`<div aria-live="polite"[^>]*><p id="${errorId}"`));
    expect(markup.match(/<div aria-live="polite"[^>]*data-input-error-slot=""><\/div>/g)).toHaveLength(1);

    expect(inputTag(markup, "password")).not.toContain("aria-invalid");
    expect(inputTag(markup, "password_repeat")).toContain('aria-invalid="true"');
    expect(markup).toContain("don’t match.");
  });

  it("fr39_form_error_is_one_alert", () => {
    const markup = html(
      <SignupCard values={FORM} errors={{}} formError="Something went wrong. Try again." passwordShown={false} />,
    );
    expect(markup.match(/role="alert"/g)).toHaveLength(1);
    expect(markup).toMatch(/role="alert"[^>]*border-error bg-error-tint/);
    expect(markup).toContain("Something went wrong. Try again.");
  });
});

describe("fr39 password show", () => {
  it("fr39_show_toggles_the_password_type", () => {
    const hidden = html(<PasswordInput id="p" name="password" shown={false} onShownChange={() => {}} />);
    expect(inputTag(hidden, "password")).toContain('type="password"');
    expect(hidden).toContain(">Show</button>");

    const shown = html(<PasswordInput id="p" name="password" shown onShownChange={() => {}} />);
    expect(inputTag(shown, "password")).toContain('type="text"');
    expect(shown).toContain(">Hide</button>");
  });

  it("fr39_show_button_flips_shown", () => {
    const onShownChange = vi.fn();
    const element = PasswordInput({ id: "p", shown: false, onShownChange });
    // The second child is the Show button; its click asks for the opposite state.
    const button = (element.props.children as { props: { onClick: () => void } }[])[1];
    button.props.onClick();
    expect(onShownChange).toHaveBeenCalledWith(true);

    const shownElement = PasswordInput({ id: "p", shown: true, onShownChange });
    (shownElement.props.children as { props: { onClick: () => void } }[])[1].props.onClick();
    expect(onShownChange).toHaveBeenLastCalledWith(false);
  });
});

describe("fr39 signup errors", () => {
  it("fr39_field_errors_are_read_from_validation_details", () => {
    const error = validationError([
      { field: "username", message: TAKEN },
      { field: "password_repeat", message: MISMATCH },
    ]);
    expect(fieldErrorsOf(error)).toEqual({ username: TAKEN, password_repeat: MISMATCH });
    expect(fieldErrorsOf(new ApiError(500, "internal", "x", [{ field: "username", message: "y" }]))).toEqual({});
    expect(fieldErrorsOf(validationError([{ field: "other", message: "z" }]))).toEqual({});
  });

  it("fr39_first_failing_field_is_in_form_order", () => {
    expect(firstFailingField({ password_repeat: MISMATCH, username: TAKEN })).toBe("username");
    expect(firstFailingField({ password_repeat: MISMATCH, password: "Use at least 4 characters." })).toBe("password");
    expect(firstFailingField({})).toBeNull();
  });

  it("fr39_focus_goes_to_the_first_failing_field", async () => {
    const error = validationError([
      { field: "password", message: "Use at least 4 characters." },
      { field: "password_repeat", message: MISMATCH },
    ]);
    const outcome = await runSignup(FORM, {
      post: async () => Promise.reject(error),
      invalidateSession: vi.fn(),
      navigate: vi.fn(),
    });
    expect(outcome).toEqual({
      kind: "field-errors",
      errors: { password: "Use at least 4 characters.", password_repeat: MISMATCH },
      focus: "password",
    });

    const focus = { username: vi.fn(), password: vi.fn(), password_repeat: vi.fn() };
    const refs = Object.fromEntries(
      Object.entries(focus).map(([field, fn]) => {
        const ref = createRef<HTMLInputElement>();
        (ref as { current: unknown }).current = { focus: fn };
        return [field, ref];
      }),
    ) as SignupFieldRefs;
    if (outcome.kind === "field-errors") focusField(refs, outcome.focus);
    expect(focus.password).toHaveBeenCalledOnce();
    expect(focus.username).not.toHaveBeenCalled();
  });

  it("fr39_other_errors_are_one_form_message", async () => {
    const navigate = vi.fn();
    const outcome = await runSignup(FORM, {
      post: async () => Promise.reject(new TypeError("network")),
      invalidateSession: vi.fn(),
      navigate,
    });
    expect(outcome).toEqual({ kind: "failed", message: "Something went wrong. Try again." });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("fr39_full_demo_limit_reached_is_one_form_message", async () => {
    const navigate = vi.fn();
    const invalidateSession = vi.fn();
    const outcome = await runSignup(FORM, {
      post: async () =>
        Promise.reject(new ApiError(409, "limit_reached", ACCOUNT_LIMIT, [{ limit: "max_accounts" }])),
      invalidateSession,
      navigate,
    });
    expect(outcome).toEqual({ kind: "failed", message: ACCOUNT_LIMIT });
    expect(navigate).not.toHaveBeenCalled();
    expect(invalidateSession).not.toHaveBeenCalled();
  });
});

describe("fr39 signup success", () => {
  it("fr39_success_invalidates_the_session_then_opens_saved_plans", async () => {
    const calls: string[] = [];
    const outcome = await runSignup(FORM, {
      post: async () => ({ user: "Kari7" }),
      invalidateSession: async () => {
        calls.push("invalidate");
      },
      navigate: () => calls.push("navigate"),
    });
    expect(outcome).toEqual({ kind: "signed-up", user: "Kari7" });
    expect(calls).toEqual(["invalidate", "navigate"]);
    expect(SESSION_KEY).toEqual(["session"]);
    expect(SAVED_PLANS_HREF).toBe("/plans");
  });

  it("fr39_post_signup_sends_json_once", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ user: "Kari7" }), { status: 201 }));
    await expect(postSignup(FORM, fetchImpl)).resolves.toEqual({ user: "Kari7" });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect([url, init.method]).toEqual(["/api/auth/signup", "POST"]);
    expect(JSON.parse(init.body as string)).toEqual(FORM);
  });

  it("fr39_post_signup_rejects_with_the_envelope", async () => {
    const body = JSON.stringify({
      error: { code: "validation_failed", message: TAKEN, details: [{ field: "username", message: TAKEN }] },
    });
    const fetchImpl = vi.fn(async () => new Response(body, { status: 422 }));
    const error = await postSignup(FORM, fetchImpl).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("validation_failed");
    expect(fieldErrorsOf(error as ApiError)).toEqual({ username: TAKEN });
  });
});

// ---- Story 9.2 (FR-40) ----

const WRONG_LOGIN = "Wrong username or password. Check both and try again.";
const AUTH_ON: Session = { user: null, feature_auth: true, feature_demo: false, max_upload_bytes: 1 };

function withQueryClient(node: ReactNode): string {
  return html(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);
}

describe("fr40 log in card", () => {
  it("fr40_card_shows_title_lead_fields_show_submit_and_create_account_link", () => {
    const markup = html(<LoginCard values={{ username: "", password: "" }} passwordShown={false} />);
    expect(markup).toContain("max-w-[380px]");
    expect(markup.match(new RegExp(`>${LOGIN_TITLE}<`, "g"))).toHaveLength(2); // title and submit
    expect(LOGIN_LEAD).toBe("Plans are shared by everyone who logs in.");
    expect(markup).toContain(LOGIN_LEAD);
    expect(markup).toContain(">Username</label>");
    expect(markup).toContain(">Password</label>");
    expect(markup).toContain(">Show</button>");
    expect(markup).toMatch(/<button[^>]*type="submit"[^>]*w-full/);
    expect(markup).toContain("No account?");
    expect(markup).toContain(`href="${SIGNUP_HREF}"`);
    expect(markup).toContain(">Create account</a>");
    expect(markup).not.toContain('role="alert"');
  });

  it("fr40_wrong_login_shows_one_alert_keeps_username_and_hides_the_cleared_password", () => {
    const before: LoginFormState = {
      values: { username: "Kari7", password: "nope" },
      formError: null,
      passwordShown: true,
    };
    const after = afterFailedLogin(before, { kind: "wrong-login", message: WRONG_LOGIN });
    expect(after).toEqual({ values: { username: "Kari7", password: "" }, formError: WRONG_LOGIN, passwordShown: false });

    const markup = html(
      <LoginCard values={after.values} formError={after.formError} passwordShown={after.passwordShown} />,
    );
    expect(markup.match(/role="alert"/g)).toHaveLength(1);
    expect(markup).toMatch(/role="alert"[^>]*border-error bg-error-tint/);
    expect(markup).toContain(WRONG_LOGIN);
    // The alert sits above the fields.
    expect(markup.indexOf('role="alert"')).toBeLessThan(markup.indexOf('name="username"'));
    expect(inputTag(markup, "username")).toContain('value="Kari7"');
    expect(inputTag(markup, "password")).toContain('value=""');
    expect(inputTag(markup, "password")).toContain('type="password"');
  });

  it("fr40_wrong_login_focuses_the_password", () => {
    const focus = vi.fn();
    const ref = createRef<HTMLInputElement>();
    (ref as { current: unknown }).current = { focus };
    focusAfterFailedLogin({ kind: "wrong-login", message: WRONG_LOGIN }, ref);
    expect(focus).toHaveBeenCalledOnce();
    focusAfterFailedLogin({ kind: "failed", message: "x" }, ref);
    expect(focus).toHaveBeenCalledOnce();
  });

  it("fr40_other_errors_keep_both_fields", () => {
    const before: LoginFormState = { values: { username: "Kari7", password: "secret" }, formError: null, passwordShown: true };
    expect(afterFailedLogin(before, { kind: "failed", message: "Something went wrong. Try again." })).toEqual({
      ...before,
      formError: "Something went wrong. Try again.",
    });
  });
});

describe("fr40 log in requests", () => {
  it("fr40_unauthenticated_is_a_wrong_login_and_never_navigates", async () => {
    const navigate = vi.fn();
    const invalidateSession = vi.fn();
    const outcome = await runLogin(
      { username: "Kari7", password: "nope" },
      {
        post: async () => Promise.reject(new ApiError(401, "unauthenticated", WRONG_LOGIN)),
        invalidateSession,
        navigate,
      },
    );
    expect(outcome).toEqual({ kind: "wrong-login", message: WRONG_LOGIN });
    expect(navigate).not.toHaveBeenCalled();
    expect(invalidateSession).not.toHaveBeenCalled();

    const other = await runLogin(
      { username: "Kari7", password: "nope" },
      { post: async () => Promise.reject(new TypeError("network")), invalidateSession, navigate },
    );
    expect(other).toEqual({ kind: "failed", message: "Something went wrong. Try again." });
  });

  it("fr40_login_locked_is_one_alert_and_keeps_both_fields", async () => {
    const navigate = vi.fn();
    const invalidateSession = vi.fn();
    const outcome = await runLogin(
      { username: "Kari7", password: "secret" },
      {
        post: async () => Promise.reject(new ApiError(429, "login_locked", LOGIN_LOCKED)),
        invalidateSession,
        navigate,
      },
    );
    expect(outcome).toEqual({ kind: "failed", message: LOGIN_LOCKED });
    expect(navigate).not.toHaveBeenCalled();
    expect(invalidateSession).not.toHaveBeenCalled();

    const before: LoginFormState = { values: { username: "Kari7", password: "secret" }, formError: null, passwordShown: false };
    const after = afterFailedLogin(before, { kind: "failed", message: LOGIN_LOCKED });
    expect(after).toEqual({ ...before, formError: LOGIN_LOCKED });
    const markup = html(
      <LoginCard values={after.values} formError={after.formError} passwordShown={after.passwordShown} />,
    );
    expect(markup.match(/role="alert"/g)).toHaveLength(1);
    expect(markup).toContain(LOGIN_LOCKED);
    expect(inputTag(markup, "username")).toContain('value="Kari7"');
    expect(inputTag(markup, "password")).toContain('value="secret"');
  });

  it("fr40_success_awaits_the_session_refetch_then_opens_saved_plans", async () => {
    const calls: string[] = [];
    const outcome = await runLogin(
      { username: "kari7", password: "secret" },
      {
        post: async () => ({ user: "Kari7" }),
        invalidateSession: async () => {
          await Promise.resolve();
          calls.push("invalidate");
        },
        navigate: () => calls.push("navigate"),
      },
    );
    expect(outcome).toEqual({ kind: "logged-in", user: "Kari7" });
    expect(calls).toEqual(["invalidate", "navigate"]);
  });

  it("fr40_post_login_and_logout_send_json_once", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ user: "Kari7" }), { status: 200 }));
    await expect(postLogin({ username: "kari7", password: "secret" }, fetchImpl)).resolves.toEqual({ user: "Kari7" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect([url, init.method]).toEqual(["/api/auth/login", "POST"]);

    const logoutFetch = vi.fn(async () => new Response(null, { status: 204 }));
    await expect(postLogout(logoutFetch)).resolves.toBeUndefined();
    expect(logoutFetch).toHaveBeenCalledOnce();
    expect((logoutFetch.mock.calls[0] as unknown as [string, RequestInit])[0]).toBe("/api/auth/logout");
  });
});

describe("fr50 demo version", () => {
  it("fr50_run_demo_refreshes_the_session_then_opens_saved_plans", async () => {
    const calls: string[] = [];
    const outcome = await runDemo({
      post: async () => {
        calls.push("post");
        return { user: "demo" };
      },
      invalidateSession: async () => {
        await Promise.resolve();
        calls.push("invalidate");
      },
      navigate: () => calls.push("navigate"),
    });
    expect(outcome).toEqual({ kind: "logged-in", user: "demo" });
    expect(calls).toEqual(["post", "invalidate", "navigate"]);
  });

  it("fr50_run_demo_failure_is_one_message_and_never_navigates", async () => {
    const navigate = vi.fn();
    const invalidateSession = vi.fn();
    const outcome = await runDemo({
      post: async () => Promise.reject(new ApiError(404, "not_found", "Not found.")),
      invalidateSession,
      navigate,
    });
    expect(outcome).toEqual({ kind: "failed", message: "Not found." });
    expect(navigate).not.toHaveBeenCalled();
    expect(invalidateSession).not.toHaveBeenCalled();

    const network = await runDemo({
      post: async () => Promise.reject(new TypeError("network")),
      invalidateSession,
      navigate,
    });
    expect(network).toEqual({ kind: "failed", message: "Something went wrong. Try again." });

    // The page keeps both fields and shows the message in the one alert.
    const before: LoginFormState = { values: { username: "Kari7", password: "secret" }, formError: null, passwordShown: false };
    const after = afterFailedLogin(before, outcome as Exclude<typeof outcome, { kind: "logged-in" }>);
    expect(after).toEqual({ ...before, formError: "Not found." });
    const markup = html(
      <LoginCard values={after.values} formError={after.formError} passwordShown={false} demo />,
    );
    expect(markup.match(/role="alert"/g)).toHaveLength(1);
    expect(inputTag(markup, "password")).toContain('value="secret"');
  });

  it("fr50_post_demo_sends_one_empty_json_post", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ user: "demo" }), { status: 200 }));
    await expect(postDemo(fetchImpl)).resolves.toEqual({ user: "demo" });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect([url, init.method, init.body]).toEqual(["/api/auth/demo", "POST", "{}"]);
  });

  it("fr50_card_shows_or_rule_and_full_width_demo_button_only_when_demo_is_on", () => {
    expect(DEMO_VERSION_LABEL).toBe("Demo version");
    const off = html(<LoginCard values={{ username: "", password: "" }} passwordShown={false} />);
    expect(off).not.toContain(DEMO_VERSION_LABEL);
    expect(off).not.toContain(">or<");

    const on = html(<LoginCard values={{ username: "", password: "" }} passwordShown={false} demo />);
    const button = on.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${DEMO_VERSION_LABEL}</button>`));
    expect(button, "demo button").not.toBeNull();
    expect(button![0]).toContain("w-full");
    expect(button![0]).toContain("border-border"); // tertiary
    expect(button![0]).toContain('data-icon="play"');
    expect(button![0]).toContain('type="button"');
    // The "or" rule sits after the Create account link and before the button.
    const or = on.indexOf(">or<");
    expect(or).toBeGreaterThan(on.indexOf(">Create account</a>"));
    expect(or).toBeLessThan(on.indexOf(DEMO_VERSION_LABEL));
    expect(on.match(/<span aria-hidden="true" class="h-px flex-1 bg-border"><\/span>/g)).toHaveLength(2);
  });

  it("fr50_busy_disables_log_in_and_demo_version", () => {
    const markup = html(<LoginCard values={{ username: "", password: "" }} passwordShown={false} demo busy />);
    expect(markup.match(/aria-disabled="true"/g)).toHaveLength(2);
  });
});

describe("fr40 page guard", () => {
  const user: Session = { ...AUTH_ON, user: "Kari7" };

  it("fr40_guard_decides_per_path_and_session", () => {
    expect(guardDecision("/plans", { isPending: true })).toBe("wait");
    expect(guardDecision("/plans", { isPending: false, data: AUTH_ON })).toBe("redirect");
    expect(guardDecision("/", { isPending: false, data: AUTH_ON })).toBe("redirect");
    expect(guardDecision("/plans", { isPending: false, data: user })).toBe("render");
    expect(guardDecision("/plans", { isPending: false, data: { ...AUTH_ON, feature_auth: false } })).toBe("render");
    expect(guardDecision("/plans", { isPending: false, data: undefined })).toBe("render"); // session failed
    for (const path of [LOGIN_HREF, SIGNUP_HREF]) {
      expect(guardDecision(path, { isPending: true })).toBe("render");
      expect(guardDecision(path, { isPending: false, data: AUTH_ON })).toBe("render");
    }
  });

  it("fr40_guard_replaces_to_login_only_on_redirect", () => {
    const router = { replace: vi.fn() };
    followGuard("render", router);
    followGuard("wait", router);
    expect(router.replace).not.toHaveBeenCalled();
    followGuard("redirect", router);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
  });

  it("fr40_guard_renders_nothing_without_a_session_and_children_otherwise", () => {
    const app = (
      <AuthGuard>
        <p>app</p>
      </AuthGuard>
    );
    nav.session = { isPending: true, data: undefined };
    expect(html(app)).toBe("");
    nav.session = { isPending: false, data: AUTH_ON };
    expect(html(app)).toBe("");
    nav.session = { isPending: false, data: user };
    expect(html(app)).toBe("<p>app</p>");
    nav.session = { isPending: false, data: { ...AUTH_ON, feature_auth: false } };
    expect(html(app)).toBe("<p>app</p>");
    nav.session = { isPending: false, data: AUTH_ON };
    nav.pathname = LOGIN_HREF;
    expect(html(app)).toBe("<p>app</p>");
  });
});

describe("fr40 log out", () => {
  it("fr40_logout_clears_the_cache_marks_logged_out_then_opens_login", async () => {
    const calls: string[] = [];
    const outcome = await runLogout({
      post: async () => {
        calls.push("post");
      },
      clearCache: () => calls.push("clear"),
      setLoggedOut: () => calls.push("logged-out"),
      navigate: () => calls.push("navigate"),
    });
    expect(outcome).toEqual({ kind: "logged-out" });
    expect(calls).toEqual(["post", "clear", "logged-out", "navigate"]);
  });

  it("fr40_failed_logout_keeps_the_session", async () => {
    const navigate = vi.fn();
    const clearCache = vi.fn();
    const outcome = await runLogout({
      post: async () => Promise.reject(new TypeError("network")),
      clearCache,
      setLoggedOut: vi.fn(),
      navigate,
    });
    expect(outcome).toEqual({ kind: "failed", message: "Something went wrong. Try again." });
    expect(clearCache).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("fr40_avatar_initials_are_the_first_two_letters_upper_cased", () => {
    expect(avatarInitials("demo")).toBe("DE");
    expect(avatarInitials("a")).toBe("A");
    expect(avatarInitials("Kari7")).toBe("KA");
    // A capital that expands ("ß" to "SS") still leaves two letters.
    expect(avatarInitials("ßa")).toBe("SS");
    // By code point: a letter outside the BMP is one character, not two halves.
    expect(avatarInitials("\u{1D49C}bc")).toBe("\u{1D49C}B");
  });

  it("fr40_user_menu_shows_the_ink_avatar_only_with_auth_and_a_user", () => {
    nav.session = { isPending: false, data: { ...AUTH_ON, user: "Kari7" } };
    const markup = withQueryClient(<UserMenu />);
    expect(markup).toContain('aria-label="User menu"');
    expect(markup).toContain('aria-haspopup="menu"');
    expect(markup).toMatch(/class="[^"]*size-\[34px\][^"]*rounded-full[^"]*bg-ink[^"]*text-white[^"]*"[^>]*>KA<\/button>/);
    expect(markup).not.toContain("Log out");
    nav.session = { isPending: false, data: AUTH_ON };
    expect(withQueryClient(<UserMenu />)).toBe("");
    nav.session = { isPending: false, data: { ...AUTH_ON, user: "Kari7", feature_auth: false } };
    expect(withQueryClient(<UserMenu />)).toBe("");
  });

  it("fr40_toolbar_puts_the_account_slot_at_the_right_end_off_auth_pages", () => {
    const account = <button type="button">Account</button>;
    nav.pathname = SAVED_PLANS_HREF;
    expect(withQueryClient(<Toolbar account={account} />)).toMatch(/ml-auto[^>]*><button type="button">Account/);
    nav.pathname = LOGIN_HREF;
    expect(withQueryClient(<Toolbar account={account} />)).not.toContain("Account");
  });
});

describe("fr50 front page guard and Log out (Story 9.6)", () => {
  const DEMO_ON: Session = { ...AUTH_ON, feature_demo: true };

  it("fr50_guard_lets_slash_through_only_with_demo_on", () => {
    expect(guardDecision(FRONT_PAGE_HREF, { isPending: false, data: DEMO_ON })).toBe("render");
    expect(guardDecision(FRONT_PAGE_HREF, { isPending: false, data: { ...DEMO_ON, user: "demo" } })).toBe("render");
    expect(guardDecision(FRONT_PAGE_HREF, { isPending: true })).toBe("wait");
    // Demo off: `/` still needs a login (Story 9.2); other pages need one with demo on too.
    expect(guardDecision(FRONT_PAGE_HREF, { isPending: false, data: AUTH_ON })).toBe("redirect");
    expect(guardDecision(SAVED_PLANS_HREF, { isPending: false, data: DEMO_ON })).toBe("redirect");
    // Demo on with auth off has no front page; the guard renders `/` as for any page with auth off.
    expect(guardDecision(FRONT_PAGE_HREF, { isPending: false, data: { ...DEMO_ON, feature_auth: false } })).toBe(
      "render",
    );
  });

  it("fr40_logout_href_is_the_front_page_with_demo_on_else_login", () => {
    expect(logoutHref(DEMO_ON)).toBe("/");
    expect(logoutHref(AUTH_ON)).toBe(LOGIN_HREF);
    expect(logoutHref(undefined)).toBe(LOGIN_HREF);
  });

  async function logOutWith(session: Session) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(SESSION_KEY, session);
    queryClient.setQueryData(["plans"], []);
    const router = { replace: vi.fn() };
    const outcome = await logOutAndLeave({ session, queryClient, router, post: async () => {} });
    return { outcome, router, queryClient };
  }

  it("fr40_user_menu_log_out_opens_the_front_page_with_demo_on_and_login_with_demo_off", async () => {
    const on = await logOutWith({ ...DEMO_ON, user: "demo" });
    expect(on.outcome).toEqual({ kind: "logged-out" });
    expect(on.router.replace).toHaveBeenCalledExactlyOnceWith("/");
    expect(on.queryClient.getQueryData<Session>(SESSION_KEY)?.user).toBeNull();
    expect(on.queryClient.getQueryData(["plans"])).toBeUndefined();
    followGuardAfterLogout("render", "/", { replace: vi.fn() }); // arrive; ends the hold

    const off = await logOutWith({ ...AUTH_ON, user: "Kari7" });
    expect(off.router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
    followGuardAfterLogout("render", LOGIN_HREF, { replace: vi.fn() });
  });

  it("fr40_guard_leaves_log_out_its_own_navigation_then_resumes", () => {
    const router = { replace: vi.fn() };
    leaveTo("/");
    // The page being left sees a logged-out session: Log out navigates, not the guard.
    expect(followGuardAfterLogout("redirect", SAVED_PLANS_HREF, router)).toBeGreaterThan(0);
    expect(router.replace).not.toHaveBeenCalled();
    // The front page opens: the hold ends and the guard works as before.
    expect(followGuardAfterLogout("render", "/", router)).toBe(0);
    followGuardAfterLogout("redirect", SAVED_PLANS_HREF, router);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
    // Session expiry never sets the hold, so a 401 still opens Log in.
    router.replace.mockReset();
    followGuardAfterLogout("redirect", "/plans/p1/overview", router);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
  });

  it("fr40_an_aborted_log_out_navigation_does_not_leave_the_hold_set", () => {
    const router = { replace: vi.fn() };
    leaveTo("/", 1_000);
    // Log out's navigation never arrives: the page being left waits for it, but not for ever.
    expect(followGuardAfterLogout("redirect", SAVED_PLANS_HREF, router, 1_000)).toBe(LEAVE_HOLD_MS);
    expect(followGuardAfterLogout("redirect", SAVED_PLANS_HREF, router, 1_000 + LEAVE_HOLD_MS - 1)).toBe(1);
    expect(router.replace).not.toHaveBeenCalled();
    // Once the hold runs out, the guard redirects to Log in and the hold is gone.
    expect(followGuardAfterLogout("redirect", SAVED_PLANS_HREF, router, 1_000 + LEAVE_HOLD_MS)).toBe(0);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
    router.replace.mockReset();
    // A later session loss on any page opens Log in at once.
    followGuardAfterLogout("redirect", "/plans/p1/overview", router, 1_000 + LEAVE_HOLD_MS + 1);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
  });

  it("fr50_demo_version_button_is_tertiary_with_play_and_disabled_with_a_reason_while_busy", () => {
    const idle = withQueryClient(<DemoVersionButton />);
    expect(idle).toMatch(/<button[^>]*border-border[^>]*>.*data-icon="play".*Demo version<\/button>/);
    expect(idle).not.toContain("aria-disabled");
    const busy = html(<DemoVersionButtonView busy />);
    expect(busy).toContain('aria-disabled="true"');
    expect(busy).toContain(DEMO_VERSION_BUSY_REASON);
  });

  it("fr50_demo_version_button_success_navigates_after_invalidating_and_stays_busy", async () => {
    const calls: string[] = [];
    const outcome = await pressDemoVersion({
      post: async () => ({ user: "demo" }),
      invalidateSession: async () => calls.push("invalidate"),
      navigate: () => calls.push("navigate"),
      setBusy: (busy) => calls.push(`busy:${busy}`),
      notify: (message) => calls.push(`toast:${message}`),
    });
    expect(outcome).toEqual({ kind: "logged-in", user: "demo" });
    expect(calls).toEqual(["busy:true", "invalidate", "navigate"]);
  });

  it("fr50_demo_version_button_failure_toasts_and_re_enables", async () => {
    const calls: string[] = [];
    const outcome = await pressDemoVersion({
      post: async () => Promise.reject(new ApiError(404, "not_found", "Not found.", [])),
      invalidateSession: async () => calls.push("invalidate"),
      navigate: () => calls.push("navigate"),
      setBusy: (busy) => calls.push(`busy:${busy}`),
      notify: (message) => calls.push(`toast:${message}`),
    });
    expect(outcome).toEqual({ kind: "failed", message: "Not found." });
    expect(calls).toEqual(["busy:true", "busy:false", "toast:Not found."]);
  });
});

describe("fr40 return after Log in", () => {
  it("fr40_login_success_opens_the_restored_page_else_saved_plans", () => {
    const expiry = new SessionExpiry();
    expect(afterLoginHref("Kari7", expiry)).toBe(SAVED_PLANS_HREF);
    void expiry.expire("/plans/p1/locations?aisle=A", "Kari7");
    expect(afterLoginHref("Kari7", expiry)).toBe("/plans/p1/locations?aisle=A");
    expect(afterLoginHref("Kari7", expiry)).toBe(SAVED_PLANS_HREF);
  });

  it("fr40_held_change_is_dropped_when_another_user_logs_in", async () => {
    const expiry = new SessionExpiry();
    const held = expiry.expire("/plans/p1/parts", "Kari7");
    // Another user still returns to the same page; only the held change is dropped.
    expect(afterLoginHref("Ola", expiry)).toBe("/plans/p1/parts");
    expect(await held).toBe("other-user");
  });

  it("fr40_same_user_still_saves_held_change", async () => {
    const expiry = new SessionExpiry();
    const held = expiry.expire("/plans/p1/parts", "Kari7");
    expect(afterLoginHref("Kari7", expiry)).toBe("/plans/p1/parts");
    expect(await held).toBe("same-user");
  });

  it("fr40_create_account_and_unknown_user_drop_the_held_change", async () => {
    const expiry = new SessionExpiry();
    const afterSignup = expiry.expire("/plans/p1/parts", "Kari7");
    expect(afterLoginHref(null, expiry)).toBe("/plans/p1/parts");
    expect(await afterSignup).toBe("other-user");
    const unknown = expiry.expire("/plans/p1/parts", null);
    afterLoginHref("Kari7", expiry);
    expect(await unknown).toBe("other-user");
  });

  it("fr40_login_signup_and_demo_navigate_as_the_user_who_logged_in", async () => {
    const users: string[] = [];
    await runLogin(
      { username: "kari7", password: "secret" },
      { post: async () => ({ user: "Kari7" }), invalidateSession: async () => {}, navigate: (u) => users.push(u) },
    );
    await runDemo({ post: async () => ({ user: "demo" }), invalidateSession: async () => {}, navigate: (u) => users.push(u) });
    await runSignup(
      { username: "Ola", password: "secret", password_repeat: "secret" },
      { post: async () => ({ user: "Ola" }), invalidateSession: async () => {}, navigate: (u) => users.push(u) },
    );
    expect(users).toEqual(["Kari7", "demo", "Ola"]);
  });
});

// Epic-9 retro item 80 (R8): a deep link opened while logged out opens again after Log in.
describe("fr40 retro80 deep link after Log in", () => {
  const DEEP = "/plans/A/locations?aisle=B";

  it("fr40_retro80_a_deep_link_opened_logged_out_opens_after_log_in", () => {
    const expiry = new SessionExpiry();
    const router = { replace: vi.fn() };
    const pathname = "/plans/A/locations";
    expect(guardDecision(pathname, { isPending: false, data: AUTH_ON })).toBe("redirect");
    followGuardAfterLogout("redirect", pathname, router, Date.now(), "?aisle=B", expiry);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
    expect(afterLoginHref("Kari7", expiry)).toBe(DEEP);
  });

  it("fr40_retro80_a_plain_visit_still_opens_saved_plans", () => {
    const expiry = new SessionExpiry();
    followGuard("redirect", { replace: vi.fn() }, SAVED_PLANS_HREF, expiry);
    expect(afterLoginHref("Kari7", expiry)).toBe(SAVED_PLANS_HREF);
    // The front page `/` is not recorded: after Log in it is the saved-plans list anyway.
    followGuard("redirect", { replace: vi.fn() }, FRONT_PAGE_HREF, expiry);
    expect(afterLoginHref("Kari7", expiry)).toBe(SAVED_PLANS_HREF);
  });

  it("fr40_retro80_expiry_then_guard_restores_the_expired_page_with_its_verdict", async () => {
    const expiry = new SessionExpiry();
    const held = expiry.expire("/plans/p1/parts", "Kari7");
    followGuard("redirect", { replace: vi.fn() }, DEEP, expiry);
    expect(afterLoginHref("Kari7", expiry)).toBe("/plans/p1/parts");
    expect(await held).toBe("same-user");
  });

  it("fr40_retro80_a_guard_redirect_alone_holds_nothing", () => {
    const expiry = new SessionExpiry();
    followGuard("redirect", { replace: vi.fn() }, DEEP, expiry);
    expect(expiry.isWaiting()).toBe(false);
  });

  it("fr40_retro80_the_guard_records_nothing_on_auth_pages_or_without_a_redirect", () => {
    const expiry = new SessionExpiry();
    const router = { replace: vi.fn() };
    for (const path of [LOGIN_HREF, SIGNUP_HREF]) {
      const decision = guardDecision(path, { isPending: false, data: AUTH_ON });
      expect(decision).toBe("render");
      followGuardAfterLogout(decision, path, router, Date.now(), "", expiry);
      followGuard("redirect", router, `${path}?next=1`, expiry); // auth pages are never recorded
    }
    followGuard("render", router, DEEP, expiry);
    followGuard("wait", router, DEEP, expiry);
    expect(afterLoginHref("Kari7", expiry)).toBe(SAVED_PLANS_HREF);
  });

  it("fr40_retro80_log_out_hold_records_nothing", () => {
    const expiry = new SessionExpiry();
    leaveTo(LOGIN_HREF, 1_000);
    const router = { replace: vi.fn() };
    expect(followGuardAfterLogout("redirect", "/plans/p1/overview", router, 1_000, "?x=1", expiry)).toBeGreaterThan(0);
    expect(router.replace).not.toHaveBeenCalled();
    followGuardAfterLogout("render", LOGIN_HREF, router, 1_001, "", expiry); // arrive; ends the hold
    expect(afterLoginHref("Kari7", expiry)).toBe(SAVED_PLANS_HREF);
  });

  it("fr40_retro80_a_redirect_after_an_aborted_log_out_records_nothing", () => {
    const recorder = { remember: vi.fn() };
    const router = { replace: vi.fn() };
    leaveTo(LOGIN_HREF, 1_000);
    // Log out's navigation never arrived: the hold runs out and the guard redirects the page left.
    const lapsed = 1_000 + LEAVE_HOLD_MS;
    expect(followGuardAfterLogout("redirect", "/plans/p1/overview", router, lapsed, "?x=1", recorder)).toBe(0);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith(LOGIN_HREF);
    expect(recorder.remember).not.toHaveBeenCalled();
    // The hold is gone: a later ordinary redirect records its page again.
    followGuardAfterLogout("redirect", "/plans/p2/parts", router, lapsed + 1, "?aisle=B", recorder);
    expect(recorder.remember).toHaveBeenCalledExactlyOnceWith("/plans/p2/parts?aisle=B");
  });
});

// Epic-9 retro item 80 (R12): after Log in, Create account or Demo version the cached session has
// the user at once, so a failed GET /api/session refetch does not send the planner back to Log in.
describe("fr40 retro80 session after Log in", () => {
  /** A QueryClient whose session query is cached as `cached` and watched (so it refetches). */
  function sessionClient(cached: Session | undefined, serve: () => Promise<Session>) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    if (cached) client.setQueryData(SESSION_KEY, cached);
    const observer = new QueryObserver(client, { queryKey: SESSION_KEY, queryFn: serve, staleTime: Infinity });
    cleanups.push(observer.subscribe(() => {}));
    return client;
  }

  const cleanups: (() => void)[] = [];
  afterEach(() => {
    while (cleanups.length) cleanups.pop()?.();
  });

  const failing = async (): Promise<Session> => {
    throw new ApiError(500, "internal_error", "Something went wrong.", []);
  };

  it("fr40_retro80_a_failed_session_refetch_keeps_the_logged_in_user", async () => {
    for (const run of [
      (client: QueryClient) =>
        runLogin(
          { username: "kari7", password: "secret" },
          {
            post: async () => ({ user: "Kari7" }),
            invalidateSession: (u) => refreshSessionAs(client, u),
            navigate: () => {},
          },
        ),
      (client: QueryClient) =>
        runSignup(FORM, {
          post: async () => ({ user: "Kari7" }),
          invalidateSession: (u) => refreshSessionAs(client, u),
          navigate: () => {},
        }),
      (client: QueryClient) =>
        runDemo({
          post: async () => ({ user: "Kari7" }),
          invalidateSession: (u) => refreshSessionAs(client, u),
          navigate: () => {},
        }),
    ]) {
      const serve = vi.fn(failing);
      const client = sessionClient(AUTH_ON, serve);
      await run(client);
      expect(serve).toHaveBeenCalledOnce();
      const session = client.getQueryData<Session>(SESSION_KEY);
      expect(session).toEqual({ ...AUTH_ON, user: "Kari7" });
      expect(guardDecision(SAVED_PLANS_HREF, { isPending: false, data: session })).toBe("render");
    }
  });

  it("fr40_retro80_a_successful_session_refetch_replaces_the_cache", async () => {
    const server: Session = { ...AUTH_ON, user: "Kari7", feature_demo: true };
    const client = sessionClient(AUTH_ON, async () => server);
    await runLogin(
      { username: "kari7", password: "secret" },
      { post: async () => ({ user: "Kari7" }), invalidateSession: (u) => refreshSessionAs(client, u), navigate: () => {} },
    );
    expect(client.getQueryData<Session>(SESSION_KEY)).toEqual(server);
  });

  it("fr40_retro80_a_session_never_read_stays_unread", async () => {
    // The first read failed: nothing is cached, and setting the user leaves it so.
    const client = sessionClient(undefined, failing);
    await vi.waitFor(() => expect(client.getQueryState(SESSION_KEY)?.status).toBe("error"));
    await refreshSessionAs(client, "Kari7");
    expect(client.getQueryData<Session>(SESSION_KEY)).toBeUndefined();
    // As for a failed read today: the guard renders the app.
    expect(guardDecision(SAVED_PLANS_HREF, { isPending: false, data: undefined })).toBe("render");
  });
});
