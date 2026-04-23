"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { Input, type InputProps } from "@/components/ui/input";
import {
  digitsOnly,
  formatPhone,
  isCompletePhone,
  isValidEmail,
} from "@/lib/validators";
import { cn } from "@/lib/utils";

type PhoneInputProps = Omit<InputProps, "value" | "defaultValue" | "onChange" | "type"> & {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
};

export const PhoneInput = forwardRef<HTMLInputElement, PhoneInputProps>(
  function PhoneInput(
    { value, defaultValue, onChange, required, className, onBlur, ...rest },
    ref,
  ) {
    const isControlled = value !== undefined;
    const [internal, setInternal] = useState(() =>
      formatPhone(value ?? defaultValue ?? ""),
    );
    const [touched, setTouched] = useState(false);
    const localRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
      if (isControlled) setInternal(formatPhone(value ?? ""));
    }, [value, isControlled]);

    const display = isControlled ? formatPhone(value ?? "") : internal;
    const digits = digitsOnly(display);
    const incomplete = digits.length > 0 && digits.length < 10;
    const showError = touched && incomplete;

    useEffect(() => {
      const node = localRef.current;
      if (!node) return;
      if (required && digits.length === 0) {
        node.setCustomValidity("Phone is required");
      } else if (digits.length > 0 && digits.length < 10) {
        node.setCustomValidity("Phone must be 10 digits");
      } else {
        node.setCustomValidity("");
      }
    }, [digits, required]);

    function setRefs(node: HTMLInputElement | null) {
      localRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    }

    return (
      <div className="flex flex-col gap-1">
        <Input
          {...rest}
          ref={setRefs}
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="(555) 555-5555"
          maxLength={14}
          required={required}
          value={display}
          onChange={(e) => {
            const next = formatPhone(e.target.value);
            if (!isControlled) setInternal(next);
            onChange?.(next);
          }}
          onBlur={(e) => {
            setTouched(true);
            onBlur?.(e);
          }}
          aria-invalid={showError || undefined}
          className={cn(
            showError &&
              "border-[var(--color-destructive)] focus-visible:ring-[var(--color-destructive)]",
            className,
          )}
        />
        {showError && (
          <span className="text-xs text-[var(--color-destructive)]">
            Enter a 10-digit phone number.
          </span>
        )}
      </div>
    );
  },
);

type EmailInputProps = Omit<InputProps, "type">;

export const EmailInput = forwardRef<HTMLInputElement, EmailInputProps>(
  function EmailInput({ className, onBlur, value, defaultValue, ...rest }, ref) {
    const [touched, setTouched] = useState(false);
    const [current, setCurrent] = useState<string>(
      typeof (value ?? defaultValue) === "string"
        ? String(value ?? defaultValue ?? "")
        : "",
    );

    useEffect(() => {
      if (value !== undefined) setCurrent(String(value ?? ""));
    }, [value]);

    const trimmed = current.trim();
    const invalid = trimmed.length > 0 && !isValidEmail(trimmed);
    const showError = touched && invalid;

    return (
      <div className="flex flex-col gap-1">
        <Input
          {...rest}
          ref={ref}
          type="email"
          autoComplete="email"
          value={value}
          defaultValue={value === undefined ? defaultValue : undefined}
          onChange={(e) => {
            setCurrent(e.target.value);
            rest.onChange?.(e);
          }}
          onBlur={(e) => {
            setTouched(true);
            onBlur?.(e);
          }}
          aria-invalid={showError || undefined}
          className={cn(
            showError &&
              "border-[var(--color-destructive)] focus-visible:ring-[var(--color-destructive)]",
            className,
          )}
        />
        {showError && (
          <span className="text-xs text-[var(--color-destructive)]">
            Enter a valid email address.
          </span>
        )}
      </div>
    );
  },
);
