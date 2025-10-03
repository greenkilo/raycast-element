import { useState, useEffect } from "react";
import { List, showToast, ToastStyle, getPreferenceValues, Action, ActionPanel, AI, environment } from "@raycast/api";

import elementsData from "./data/elements.json";
import compoundsData from "./data/compounds.json";
import { CompoundInfo } from "./interfaces/element";

const elementDetails: { [key: string]: { name: string; symbol: string; atomic_mass: number } } =
  elementsData.elements.reduce(
    (
      acc: { [key: string]: { name: string; symbol: string; atomic_mass: number } },
      element: { symbol: string; name: string; atomic_mass: number },
    ) => {
      acc[element.symbol] = { name: element.name, symbol: element.symbol, atomic_mass: element.atomic_mass };
      return acc;
    },
    {},
  );



function getCompoundName(compound: string): string {
  // Look up compound name from the compounds data file
  const compounds: { [key: string]: CompoundInfo } = compoundsData.compounds;
  if (compounds[compound]) {
    return `${compounds[compound].english} / ${compounds[compound].norwegian}`;
  }
  return compound; // Return the formula if not found
}

function getCompoundDetails(compound: string): CompoundInfo | null {
  const compounds: { [key: string]: CompoundInfo } = compoundsData.compounds;
  return compounds[compound] || null;
}

async function getAINameForCompound(compound: string): Promise<string> {
  if (!environment.canAccess(AI)) {
    showToast(ToastStyle.Failure, "AI Unavailable", "Raycast Pro subscription required.");
    return compound;
  }
  try {
    return await AI.ask(
      `Return ONLY the name of this chemical compound: ${compound}. If there is no name, return the chemical compound that was inputted.`,
      {
        creativity: "low",
        model: "gpt-3.5-turbo",
      },
    );
  } catch (error) {
    showToast(ToastStyle.Failure, "AI Error", String(error));
    return compound;
  }
}

// Expand groups like (SO4)3 into SO4SO4SO4
function expandParentheses(formula: string): string {
  const groupRegex = /\(([^)]+)\)(\d*)/g;
  let expanded = formula;
  let match;
  while ((match = groupRegex.exec(expanded)) !== null) {
    const factor = parseInt(match[2] || "1", 10);
    let subExpanded = "";
    const subRegex = /([A-Z][a-z]*)(\d*)/g;
    let subMatch;
    while ((subMatch = subRegex.exec(match[1])) !== null) {
      const subElement = subMatch[1];
      const subCount = parseInt(subMatch[2] || "1", 10) * factor;
      subExpanded += subElement + (subCount > 1 ? subCount : "");
    }
    expanded = expanded.replace(match[0], subExpanded);
    groupRegex.lastIndex = 0; // reset regex index
  }
  return expanded;
}

// Modify the existing calculateMolarMass to call expandParentheses
const calculateMolarMass = (compound: string) => {
  const expanded = expandParentheses(compound);
  let mass = 0;
  const elements: { element: string; symbol: string; count: number; mass: number }[] = [];
  const regex = /([A-Z][a-z]*)(\d*)/g;
  let match;
  while ((match = regex.exec(expanded)) !== null) {
    const element = match[1];
    const count = parseInt(match[2] || "1", 10);
    if (elementDetails[element]) {
      const elementMass = elementDetails[element].atomic_mass * count;
      mass += elementMass;
      elements.push({
        element: elementDetails[element].name,
        symbol: elementDetails[element].symbol,
        count,
        mass: elementMass,
      });
    } else {
      showToast(ToastStyle.Failure, "Unknown element", `Element ${element} is not recognized.`);
      return { mass: 0, elements: [], name: "" };
    }
  }
  return { mass, elements, name: "" }; // Remove name from here
};

export default function CalculateMolarMass() {
  const [compound, setCompound] = useState("");
  const [molarMass, setMolarMass] = useState<number | null>(null);
  const [elements, setElements] = useState<{ element: string; symbol: string; count: number; mass: number }[]>([]);
  const [compoundName, setCompoundName] = useState<string>("");
  const [compoundDetails, setCompoundDetails] = useState<CompoundInfo | null>(null);
  const { decimalPlaces } = getPreferenceValues<{ decimalPlaces: string }>();

  useEffect(() => {
    if (compound) {
      const { mass, elements } = calculateMolarMass(compound);
      const name = getCompoundName(compound);
      const details = getCompoundDetails(compound);
      setMolarMass(mass);
      setElements(elements);
      setCompoundName(name);
      setCompoundDetails(details);
    } else {
      setMolarMass(null);
      setElements([]);
      setCompoundName("");
      setCompoundDetails(null);
    }
  }, [compound]);

  return (
    <List searchBarPlaceholder="Enter compound (e.g., H2O)" onSearchTextChange={setCompound} throttle>
      {compoundName && (
        <List.Item
          title={`Compound Name: ${compoundName}`}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Compound Name" content={compoundName} />
            </ActionPanel>
          }
        />
      )}
      {compoundDetails && compoundDetails.phase && (
        <List.Item
          title={`Phase: ${compoundDetails.phase}`}
          accessories={compoundDetails.appearance ? [{ text: compoundDetails.appearance }] : []}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Phase" content={compoundDetails.phase} />
            </ActionPanel>
          }
        />
      )}
      {compoundDetails && (compoundDetails.melting_point !== undefined || compoundDetails.boiling_point !== undefined) && (
        <List.Item
          title={`${compoundDetails.melting_point !== undefined ? `Melting Point: ${compoundDetails.melting_point}°C` : ''}${compoundDetails.melting_point !== undefined && compoundDetails.boiling_point !== undefined ? ' | ' : ''}${compoundDetails.boiling_point !== undefined ? `Boiling Point: ${compoundDetails.boiling_point}°C` : ''}`}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard 
                title="Copy Temperature Data" 
                content={`${compoundDetails.melting_point !== undefined ? `Melting Point: ${compoundDetails.melting_point}°C` : ''}${compoundDetails.melting_point !== undefined && compoundDetails.boiling_point !== undefined ? ' | ' : ''}${compoundDetails.boiling_point !== undefined ? `Boiling Point: ${compoundDetails.boiling_point}°C` : ''}`} 
              />
            </ActionPanel>
          }
        />
      )}
      {compoundDetails && compoundDetails.density && (
        <List.Item
          title={`Density: ${compoundDetails.density} g/cm³`}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Density" content={`${compoundDetails.density} g/cm³`} />
            </ActionPanel>
          }
        />
      )}
      {compoundDetails && compoundDetails.uses && compoundDetails.uses.length > 0 && (
        <List.Item
          title="Uses"
          subtitle={compoundDetails.uses.join(", ")}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Uses" content={compoundDetails.uses.join(", ")} />
            </ActionPanel>
          }
        />
      )}
      {compoundDetails && compoundDetails.hazards && compoundDetails.hazards.length > 0 && (
        <List.Item
          title="⚠️ Hazards"
          subtitle={compoundDetails.hazards.join(", ")}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Hazards" content={compoundDetails.hazards.join(", ")} />
            </ActionPanel>
          }
        />
      )}
      {compoundDetails && compoundDetails.acid_base_strength && (
        <List.Item
          title={`Acid/Base: ${compoundDetails.acid_base_strength}`}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Acid/Base Strength" content={compoundDetails.acid_base_strength} />
            </ActionPanel>
          }
        />
      )}
      {compoundDetails && compoundDetails.solubility && (
        <List.Item
          title={`Solubility: ${compoundDetails.solubility}`}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Solubility" content={compoundDetails.solubility} />
            </ActionPanel>
          }
        />
      )}
      {elements.map((el, index) => (
        <List.Item
          key={index}
          title={el.element}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard
                title="Copy Element Info"
                content={`Element: ${el.element}, Symbol: ${el.symbol}, Count: ${el.count}`}
              />
            </ActionPanel>
          }
          accessories={[
            { text: el.symbol },
            { text: `Count: ${el.count}` },
            { text: `Mass: ${el.mass.toFixed(parseInt(decimalPlaces))} g/mol` },
          ]}
        />
      ))}
      {molarMass !== null && (
        <List.Item
          title={`Total Molar Mass: ${molarMass.toFixed(parseInt(decimalPlaces))} g/mol`}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard
                title="Copy Molar Mass"
                content={`${molarMass.toFixed(parseInt(decimalPlaces))} g/mol`}
              />
            </ActionPanel>
          }
        />
      )}
    </List>
  );
}
