import { useState } from "react";
import { expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithI18n } from "../test/i18n";
import { CollaborationInformationFields } from "./information-block";
import { informationEstimateLocalValue } from "./information-estimate";

// information-estimate.test.ts owns the parsing and time-zone boundary matrix.
it("displays the restored instant locally without rewriting its original precision", () => {
  const estimate = "2026-11-20T18:00:30.123456+08:00";
  const onEstimate = vi.fn();
  const { rerender } = renderWithI18n(<CollaborationInformationFields condition="Receipt" estimate={estimate} required onCondition={vi.fn()} onEstimate={onEstimate} />);
  const input = screen.getByLabelText("Estimated resolution time");
  expect(input).toHaveAttribute("type", "datetime-local");
  expect(input).toHaveValue(informationEstimateLocalValue(estimate));
  expect(input).toHaveAccessibleDescription(/local time zone/);
  fireEvent.focus(input);
  fireEvent.blur(input);
  rerender(<CollaborationInformationFields condition="Updated receipt" estimate={estimate} required onCondition={vi.fn()} onEstimate={onEstimate} />);
  expect(onEstimate).not.toHaveBeenCalled();
});

it("clears the selected estimate and keeps optional-pair guidance in Chinese", () => {
  const onEstimate = vi.fn();
  function Form() {
    const [estimate, setEstimate] = useState("2026-11-20T18:00:00+08:00");
    return <CollaborationInformationFields condition="" estimate={estimate} required={false} onCondition={vi.fn()} onEstimate={value => { onEstimate(value); setEstimate(value); }} />;
  }
  renderWithI18n(<Form />, { locale: "zh-Hans" });
  expect(screen.getByText("解除信息可选；如填写，请同时提供阻塞原因、解除条件和预计解除时间。")).toBeInTheDocument();
  const input = screen.getByLabelText("预计解除时间");
  fireEvent.change(input, { target: { value: "" } });
  expect(input).toHaveValue("");
  expect(onEstimate).toHaveBeenLastCalledWith("");
});
