export type RollSelection = {
  type: string;
  base: 'fish' | 'veggie';
  fish?: string;
  vegetables: string[];
  wrap?: string;
  coating?: string;
};

/** Only catalog identifiers/names are submitted; prices are always derived from the catalog. */
export type DishCustomization = {
  removedIngredients?: string[];
  addons?: string[];
  choice?: string;
  drink?: string;
  side?: string;
  roll?: RollSelection;
  rollIds?: string[];
  /** Sauce IDs per roll, in the dish's roll order. */
  rollSauces?: string[][];
  /** One entry per unit for dishes with `unitChoices` (repeats allowed). */
  units?: string[];
  wokId?: string;
  protein?: string;
};
