/**
 * What the host gives the library: the HDS model, behind a small interface (no `getHDSModel()` singleton here), and the
 * values a typed chart would write.
 */

/** What a dataset may ask of the HDS model. Everything it writes comes from here. */
export interface ItemModel {
  template: (itemKey: string) => { streamIds: string[]; type: string };
  /** The values a method of a converter knows, and whether a person may enter them. */
  options: (converter: string, method: string) => Array<{ value: string; offered: boolean }>;
  convert: (converter: string, method: string, value: string) => Promise<{ streamIds: string[]; type: string; content: any }>;
  /** A method's notation annotations (a frequency), with the codes each is not for. */
  annotations: (converter: string, method: string) => Array<{ id: string; notFor?: string[] }>;
  /** Form values, item by item, as HDS's entry forms write them (hds-forms-js `formDataToActions`): one record per item filled. */
  write: (values: Record<string, unknown>) => Array<{ key: string; streamIds: string[]; type: string; content: any }>;
}

/** A value to load. `grid`: the box of the paper's grid it was typed from (HDS `hdsSourceGrid`), row and column from 1. */
export interface LoadValue { key: string; date: string; streamIds: string[]; type: string; content: any; grid?: { row: number; column: number } }
