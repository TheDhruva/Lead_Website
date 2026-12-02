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
        className="mb-1.5 block font-sans text-[11px] font-medium tracking-[0.04em] text-[#F6F6F4] min-[900px]:mb-2 min-[900px]:text-[11.5px]"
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
                "cursor-pointer rounded-full border font-sans text-[10.5px] leading-none transition-[border-color,background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] min-[900px]:text-[11px]",
                "inline-flex min-h-[32px] items-center px-2.5 py-1 min-[900px]:min-h-0 min-[900px]:px-[11px] min-[900px]:py-[6px]",
                "active:scale-[0.98] motion-reduce:active:scale-100",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F6F4]/70",
                compact ? "" : "py-[7px]",
                selected
                  ? "border-[rgba(255,255,255,0.85)] bg-gradient-to-b from-[#FFFFFF] to-[#E6E6E2] font-semibold text-[#111111] shadow-[inset_0_2px_3px_rgba(255,255,255,0.95),inset_0_-2px_5px_rgba(17,17,17,0.14),0_4px_12px_rgba(0,0,0,0.28)]"
                  : "border-[rgba(255,255,255,0.22)] bg-[rgba(246,246,244,0.09)] backdrop-blur-sm font-medium text-[rgba(246,246,244,0.85)] shadow-[inset_0_1px_2px_rgba(255,255,255,0.18),inset_0_-2px_4px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.18)] hover:border-[rgba(255,255,255,0.38)] hover:bg-[rgba(246,246,244,0.15)] hover:text-[#F6F6F4]",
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
