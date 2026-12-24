"use client";

import { useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, m } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import {
  type Control,
  Controller,
  type FieldErrors,
  useForm,
  useWatch,
} from "react-hook-form";

import { ChipGroup } from "@/components/ui/chip-group";
import {
  CONTACT_BUDGETS,
  CONTACT_SERVICES,
  CONTACT_TIMELINES,
  EASING_OUT,
} from "@/constants";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useSfxHandlers } from "@/hooks/use-sfx-handlers";
import { cn } from "@/lib/utils";
import {
  CONTACT_MESSAGE_MAX,
  type ContactFormValues,
  contactFormSchema,
} from "@/lib/validations/contact";
import { useAudio } from "@/providers/audio-provider";

const defaultValues: ContactFormValues = {
  name: "",
  email: "",
  service: "Website",
  budget: "Under $500",
  timeline: "Flexible",
  message: "",
  website: "",
};

const LABEL_CLASS =
  "mb-1 block font-sans text-[11px] font-semibold tracking-[0.04em] text-[#12151A] min-[900px]:mb-1.5 min-[900px]:text-[11.5px]";

const CONTROL_CLASS =
  "w-full scroll-mt-24 scroll-mb-24 rounded-[14px] border border-[rgba(255,255,255,0.65)] bg-[rgba(255,255,255,0.68)] px-3 py-2 font-sans text-base text-[#18202B] placeholder:text-[#18202B]/45 shadow-[inset_0_1px_1px_rgba(255,255,255,0.75)] transition-[border-color,background-color] duration-200 focus:border-[#2E6F40] focus:bg-white/90 focus:outline-none min-[900px]:px-3.5 min-[900px]:py-2.5 min-[900px]:text-[13.5px]";

function scrollFocusedFieldIntoView(el: HTMLElement | null) {
  if (!el || typeof window === "undefined") return;
  if (window.innerWidth >= 1024) return;
  window.setTimeout(() => {
    el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 260);
}

const ERROR_CONTROL_CLASS = "border-red-400/80 focus:border-red-400";

/**
 * Isolated character counter — owns the message useWatch subscription so
 * the parent ContactForm tree never re-renders on every keystroke.
 */
function MessageCounter({ control }: { control: Control<ContactFormValues> }) {
  const messageValue = useWatch({ control, name: "message" });
  const messageLength = messageValue?.length ?? 0;
  return (
    <p
      className="mt-1 text-right font-sans text-[11px] text-[rgba(17,17,17,0.55)] tabular-nums"
      aria-live="polite"
    >
      {messageLength}/{CONTACT_MESSAGE_MAX}
    </p>
  );
}

export function ContactForm() {
  const [submitted, setSubmitted] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { play } = useAudio();
  const { onFocus: playInputFocus } = useSfxHandlers();

  const {
    register,
    handleSubmit,
    control,
    setError,
    reset,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    mode: "onTouched",
    defaultValues,
  });

  const onInvalid = (fieldErrors: FieldErrors<ContactFormValues>) => {
    const firstKey = Object.keys(fieldErrors)[0] as
      keyof ContactFormValues | undefined;
    if (firstKey) setFocus(firstKey);
  };

  const onSubmit = async (data: ContactFormValues) => {
    setSubmissionError(null);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      let response: Response;
      try {
        response = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        fields?: Partial<Record<keyof ContactFormValues, string>>;
      } | null;

      if (!response.ok) {
        if (payload?.fields) {
          for (const [key, message] of Object.entries(payload.fields)) {
            if (message) {
              setError(key as keyof ContactFormValues, { message });
            }
          }
        }

        setSubmissionError(
          payload?.error ??
            (response.status === 413
              ? "Your message is too long. Please shorten it and try again."
              : "Something went wrong. Please try again."),
        );
        return;
      }

      setSubmitted(true);
      play("ui-click");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setSubmissionError(
          "Request timed out. Please check your connection and try again.",
        );
        return;
      }

      setSubmissionError("Something went wrong. Please try again.");
    }
  };

  const handleSendAnother = () => {
    reset(defaultValues);
    setSubmissionError(null);
    setSubmitted(false);
  };

  const nameField = register("name");
  const emailField = register("email");
  const messageField = register("message");

  return (
    <AnimatePresence mode="wait">
      {submitted ? (
        <m.div
          key="success"
          role="status"
          aria-live="polite"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.5, ease: EASING_OUT }}
          className="flex min-h-[420px] flex-col justify-center py-2 font-sans"
        >
          <div
            className="mb-5 flex h-11 w-11 items-center justify-center rounded-full border border-[rgba(17,17,17,0.16)] bg-[rgba(255,255,255,0.7)]"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 text-[#111111]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <p className="font-sans text-2xl font-bold tracking-[-0.02em] text-[#111111]">
            Message received
          </p>
          <div
            className="mt-4 h-px w-12 bg-[rgba(17,17,17,0.16)]"
            aria-hidden="true"
          />
          <p className="mt-4 max-w-sm font-sans text-sm leading-[1.65] text-[rgba(17,17,17,0.78)]">
            I&apos;ll personally review your project and get back to you within
            24 hours.
          </p>
          <p className="mt-6 font-sans text-sm text-[rgba(17,17,17,0.78)]">
            Talk soon.
          </p>
          <p className="mt-1.5 font-sans text-xs font-semibold tracking-[0.08em] text-[#111111] uppercase">
            — Dhruva
          </p>
          <button
            type="button"
            onClick={handleSendAnother}
            className="mt-7 inline-flex h-10 w-fit cursor-pointer items-center justify-center rounded-full border border-[rgba(255,255,255,0.85)] bg-[rgba(255,255,255,0.72)] lg:backdrop-blur-md px-5 font-sans text-xs font-semibold tracking-[0.06em] text-[#111111] uppercase shadow-[inset_0_2px_3px_rgba(255,255,255,0.95),0_8px_20px_rgba(17,17,17,0.12)] transition-[background-color,box-shadow] hover:bg-white"
          >
            Send another message
          </button>
        </m.div>
      ) : (
        <m.form
          key="form"
          className="flex min-w-0 flex-col gap-2.5 font-sans min-[900px]:gap-3.5"
          onSubmit={handleSubmit(onSubmit, onInvalid)}
          noValidate
          aria-label="Contact form"
          initial={false}
          exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.4, ease: EASING_OUT }}
        >
          <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 min-[900px]:gap-3">
            <div>
              <label htmlFor="contact-name" className={LABEL_CLASS}>
                Name
              </label>
              <input
                id="contact-name"
                placeholder="Jane Doe"
                autoComplete="name"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={
                  errors.name ? "contact-name-error" : undefined
                }
                className={cn(
                  CONTROL_CLASS,
                  errors.name && ERROR_CONTROL_CLASS,
                )}
                {...nameField}
                onFocus={(e) => {
                  playInputFocus();
                  scrollFocusedFieldIntoView(e.currentTarget);
                }}
              />
              <div className="mt-1 min-h-[16px]">
                {errors.name?.message ? (
                  <p
                    id="contact-name-error"
                    role="alert"
                    className="font-sans text-[11.5px] leading-4 text-red-500"
                  >
                    {errors.name.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="contact-email" className={LABEL_CLASS}>
                Email
              </label>
              <input
                id="contact-email"
                type="email"
                placeholder="jane@example.com"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? "contact-email-error" : undefined
                }
                className={cn(
                  CONTROL_CLASS,
                  errors.email && ERROR_CONTROL_CLASS,
                )}
                {...emailField}
                onFocus={(e) => {
                  playInputFocus();
                  scrollFocusedFieldIntoView(e.currentTarget);
                }}
              />
              <div className="mt-1 min-h-[16px]">
                {errors.email?.message ? (
                  <p
                    id="contact-email-error"
                    role="alert"
                    className="font-sans text-[11.5px] leading-4 text-red-500"
                  >
                    {errors.email.message}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <Controller
            name="service"
            control={control}
            render={({ field }) => (
              <ChipGroup
                name="service"
                label="Service"
                options={CONTACT_SERVICES}
                value={field.value}
                onChange={field.onChange}
                error={errors.service?.message}
                compact
              />
            )}
          />

          <Controller
            name="budget"
            control={control}
            render={({ field }) => (
              <ChipGroup
                name="budget"
                label="Budget"
                options={CONTACT_BUDGETS}
                value={field.value}
                onChange={field.onChange}
                error={errors.budget?.message}
                compact
              />
            )}
          />

          <Controller
            name="timeline"
            control={control}
            render={({ field }) => (
              <ChipGroup
                name="timeline"
                label="Timeline"
                options={CONTACT_TIMELINES}
                value={field.value}
                onChange={field.onChange}
                error={errors.timeline?.message}
                compact
              />
            )}
          />

          <div>
            <label htmlFor="contact-message" className={LABEL_CLASS}>
              Project Description
            </label>
            <textarea
              id="contact-message"
              placeholder="Tell me about your project, goals, and anything you'd like me to know..."
              rows={2}
              maxLength={CONTACT_MESSAGE_MAX}
              aria-invalid={Boolean(errors.message)}
              aria-describedby={
                errors.message ? "contact-message-error" : undefined
              }
              className={cn(
                CONTROL_CLASS,
                "min-h-[60px] resize-none min-[900px]:min-h-[82px]",
                errors.message && ERROR_CONTROL_CLASS,
              )}
              {...messageField}
              onFocus={(e) => {
                playInputFocus();
                scrollFocusedFieldIntoView(e.currentTarget);
              }}
            />
            <div className="mt-1 flex min-h-[16px] items-start justify-between gap-2">
              {errors.message?.message ? (
                <p
                  id="contact-message-error"
                  role="alert"
                  className="font-sans text-[11.5px] leading-4 text-red-500"
                >
                  {errors.message.message}
                </p>
              ) : (
                <span />
              )}
              <MessageCounter control={control} />
            </div>
          </div>

          {submissionError ? (
            <p
              role="alert"
              aria-live="polite"
              className="font-sans text-xs text-red-400"
            >
              {submissionError}
            </p>
          ) : null}

          <div
            aria-hidden="true"
            style={{ position: "absolute", left: "-9999px", top: "auto" }}
          >
            <label htmlFor="contact-website">Leave this field empty</label>
            <input
              id="contact-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              {...register("website")}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            onClick={() => play("ui-click")}
            className="group mt-1 inline-flex h-[44px] w-full cursor-pointer items-center justify-center rounded-full bg-[#12151A] font-sans text-[11.5px] font-bold tracking-[0.08em] text-[#F8FAFC] uppercase shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),inset_0_-4px_8px_rgba(0,0,0,0.45),0_12px_28px_rgba(15,23,42,0.22)] transition-[transform,background-color,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.012] hover:bg-[#1E232B] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none min-[900px]:h-[48px] min-[900px]:text-[12px]"
          >
            {isSubmitting ? (
              <span className="inline-flex items-center gap-2.5">
                <span
                  className="h-4 w-4 animate-spin rounded-full border border-[#F6F6F4]/30 border-t-[#F6F6F4]"
                  style={{ animationDuration: "0.85s" }}
                  aria-hidden="true"
                />
                SENDING
              </span>
            ) : (
              <span className="inline-flex items-center gap-2">
                <span>LET&apos;S BUILD SOMETHING GREAT</span>
                <ArrowUpRight
                  className="h-4 w-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </span>
            )}
          </button>
        </m.form>
      )}
    </AnimatePresence>
  );
}
