import type { ObjectDefinition, ObjectCategory } from './types';
import { BUILT_IN_DEFINITIONS } from './definitions';

/**
 * DefinitionRegistry: Manages object definitions and enables modular addition
 * of new geometries and features at runtime or via plugins.
 */
class DefinitionRegistry {
  private definitions: Map<string, ObjectDefinition> = new Map();

  constructor() {
    this.registerBuiltIns();
  }

  private registerBuiltIns(): void {
    for (const def of Object.values(BUILT_IN_DEFINITIONS)) {
      this.definitions.set(def.type, def);
    }
  }

  public register(def: ObjectDefinition): void {
    this.definitions.set(def.type, def);
  }

  public get(type: string): ObjectDefinition | undefined {
    return this.definitions.get(type);
  }

  public getAll(): ObjectDefinition[] {
    return Array.from(this.definitions.values());
  }

  public getByCategory(category: ObjectCategory): ObjectDefinition[] {
    return this.getAll().filter((d) => d.category === category);
  }

  public has(type: string): boolean {
    return this.definitions.has(type);
  }
}

export const registry = new DefinitionRegistry();
