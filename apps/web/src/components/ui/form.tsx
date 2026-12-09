"use client";

import { Form as FormPrimitive } from "@base-ui/react/form";
import type React from "react";
import { cn } from "@/lib/utils";

/**
 * Base UI's form: native constraint validation, focus on the first invalid
 * field on submit, and `errors` for what the server refused, by field name.
 */
export function Form<Values extends Record<string, unknown>>({
  className,
  ...props
}: FormPrimitive.Props<Values>): React.ReactElement {
  return (
    <FormPrimitive
      className={cn("flex w-full flex-col gap-5", className)}
      data-slot="form"
      {...props}
    />
  );
}

export { FormPrimitive };
