"use client";

import { type KeyboardEvent, useRef } from "react";

import { cn } from "@/lib/utils";
import { useAudio } from "@/providers/audio-provider";

interface ChipGroupProps {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  name: string;
  compact?: boolean;
}

function optionId(name: string, option: string) {
  return `${name}-${option.replace(/\s+/g, "-").toLowerCase()}`;
}

export function ChipGroup({
  label,
  options,
  value,
  onChange,
  error,
  name,
  compact = false,
}: ChipGroupProps) {
  const labelId = `${name}-label`;
  const errorId = `${name}-error`;
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const { play } = useAudio();

  const focusOption = (option: string) => {
    buttonRefs.current.get(option)?.focus();
  };

  // One soft tactile tick per genuine selection change — reselecting
  // the active option stays silent; the provider cooldown absorbs
  // rapid arrow-key sweeps.
  const selectOption = (option: string) => {
    if (option !== value) play("video-control");
    onChange(option);
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const lastIndex = options.length - 1;
    let nextIndex: number | null = null;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        nextIndex = index === lastIndex ? 0 : index + 1;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        nextIndex = index === 0 ? lastIndex : index - 1;
        break;
      case " ":
      case "Enter":
        event.preventDefault();
        selectOption(options[index]!);
        return;
      default:
        return;
    }

    event.preventDefault();
    const nextOption = options[nextIndex!]!;
    selectOption(nextOption);
    focusOption(nextOption);
  };

  return (
    <fieldset
      aria-labelledby={labelId}
      aria-describedby={error ? errorId : undefined}
    >
      <legend
        id={labelId}
        className="mb-1.5 block font-sans text-[11px] font-semibold tracking-[0.04em] text-[#111111] min-[900px]:mb-2 min-[900px]:text-[11.5px]"
      >
        {label}
      </legend>
      <div
        className={cn("flex flex-wrap gap-1.5")}
        role="radiogroup"
        aria-labelledby={labelId}
      >
        {options.map((option, index) => {
          const selected = value === option;
          const id = optionId(name, option);

          return (
            <button
              key={option}
              id={id}
              ref={(node) => {
                if (node) buttonRefs.current.set(option, node);
                else buttonRefs.current.delete(option);
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectOption(option)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                "cursor-pointer rounded-full border font-sans text-[11px] leading-none transition-[border-color,background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                "inline-flex min-h-[44px] items-center px-3.5 py-2 lg:min-h-[34px] lg:px-[12px] lg:py-[6px]",
                "active:scale-[0.98] motion-reduce:active:scale-100",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/60",
                compact ? "" : "py-[7px]",
                selected
                  ? "border-[#12151A] bg-[#12151A] font-semibold text-[#F8FAFC] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_4px_12px_rgba(15,23,42,0.2)]"
                  : "border-[rgba(255,255,255,0.55)] bg-[rgba(244,249,255,0.58)] lg:backdrop-blur-sm font-medium text-[#18202B] shadow-[inset_0_1px_1px_rgba(255,255,255,0.75),0_2px_8px_rgba(15,23,42,0.08)] hover:border-[#2E6F40]/45 hover:bg-white/80 hover:text-[#12151A]",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-sm text-error">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
