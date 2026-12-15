// JSON event cards (the moddable deck). Each file in ./cards is an array of JsonCard.
import { compileCard, type JsonCard } from "@/engine/conditions";
import { registerEvents } from "@/engine/registry";
import starter from "./cards/starter.json";

registerEvents((starter as JsonCard[]).map(compileCard));
