import React, { useMemo, useState } from 'react';
import { MASTER_BIKE_BRANDS, extractCompatibleBikesFromText } from '../../utils/bikeCompatibility';
import { Bike, Check, Plus, Search, Sparkles, Wand2, X } from 'lucide-react';

interface CompatibleBikesSelectorProps {
  selectedBikes: string[];
  isUniversal: boolean;
  partName?: string;
  partDescription?: string;
  onChangeBikes: (bikes: string[]) => void;
  onChangeUniversal: (isUniversal: boolean) => void;
}

export const CompatibleBikesSelector: React.FC<CompatibleBikesSelectorProps> = ({
  selectedBikes,
  isUniversal,
  partName,
  partDescription,
  onChangeBikes,
  onChangeUniversal,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeBrandFilter, setActiveBrandFilter] = useState<string>('All');
  const [customBikeInput, setCustomBikeInput] = useState('');

  const safeSelected = Array.isArray(selectedBikes) ? selectedBikes : [];

  const detectedFromText = useMemo(
    () => extractCompatibleBikesFromText(partName, partDescription),
    [partName, partDescription]
  );

  const missingDetected = useMemo(
    () =>
      detectedFromText.filter(
        (b) => !safeSelected.some((s) => s.toLowerCase() === b.toLowerCase())
      ),
    [detectedFromText, safeSelected]
  );

  const handleLinkDetectedBikes = (replaceExisting = false) => {
    if (detectedFromText.length === 0) return;
    if (replaceExisting) {
      onChangeBikes(detectedFromText);
    } else {
      const merged = Array.from(new Set([...safeSelected, ...detectedFromText]));
      onChangeBikes(merged);
    }
  };

  const toggleBike = (fullBikeName: string) => {
    if (safeSelected.includes(fullBikeName)) {
      onChangeBikes(safeSelected.filter((b) => b !== fullBikeName));
    } else {
      onChangeBikes([...safeSelected, fullBikeName]);
    }
  };

  const toggleWholeBrand = (brand: string, models: string[]) => {
    const fullNames = models.map((m) => `${brand} ${m}`);
    const allSelected = fullNames.every((name) => safeSelected.includes(name));
    if (allSelected) {
      onChangeBikes(safeSelected.filter((b) => !fullNames.includes(b)));
    } else {
      const merged = Array.from(new Set([...safeSelected, ...fullNames]));
      onChangeBikes(merged);
    }
  };

  const handleAddCustomBike = () => {
    const clean = customBikeInput.trim();
    if (!clean) return;
    if (!safeSelected.some((b) => b.toLowerCase() === clean.toLowerCase())) {
      onChangeBikes([...safeSelected, clean]);
    }
    setCustomBikeInput('');
  };

  const filteredBrandGroups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return MASTER_BIKE_BRANDS.filter(
      (group) => activeBrandFilter === 'All' || group.brand === activeBrandFilter
    )
      .map((group) => {
        if (!q) return group;
        const brandMatches = group.brand.toLowerCase().includes(q);
        const matchingModels = brandMatches
          ? group.models
          : group.models.filter((m) => `${group.brand} ${m}`.toLowerCase().includes(q));
        return { ...group, models: matchingModels };
      })
      .filter((group) => group.models.length > 0);
  }, [searchTerm, activeBrandFilter]);

  return (
    <div className="p-4 bg-slate-900/80 border border-slate-700/80 rounded-xl space-y-3.5">
      {/* Header & Count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Bike className="w-4 h-4" />
          </div>
          <div>
            <label className="block text-slate-200 font-bold text-xs">
              Compatible Bike Models (किन बाइक्स में लगेगा)
            </label>
            <p className="text-[10.5px] text-slate-400">
              Select BS4/BS6 models by brand, mark as Universal, or add custom models below
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-amber-300">
            {safeSelected.length} {safeSelected.length === 1 ? 'Bike' : 'Bikes'} Selected
          </span>
          {safeSelected.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeBikes([])}
              className="text-[10.5px] text-rose-400 hover:text-rose-300 font-semibold px-2 py-0.5 rounded hover:bg-rose-500/10 transition-colors"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Auto-Linked Detection from Part Name & Description */}
      {detectedFromText.length > 0 && (
        <div className="p-2.5 rounded-xl bg-sky-950/50 border border-sky-700/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <Wand2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="text-sky-200">
              Auto-detected from Name &amp; Description:{' '}
              <strong className="text-white">{detectedFromText.slice(0, 3).join(', ')}</strong>
              {detectedFromText.length > 3 ? ` +${detectedFromText.length - 3} more` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {missingDetected.length > 0 && (
              <button
                type="button"
                onClick={() => handleLinkDetectedBikes(false)}
                className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[10.5px] transition-colors"
              >
                + Link ({missingDetected.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => handleLinkDetectedBikes(true)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 font-semibold text-[10.5px] transition-colors"
              title="Replace selected bikes with only those detected from Part Name & Description"
            >
              Use Exact Match
            </button>
          </div>
        </div>
      )}

      {/* Universal Part Toggle */}
      <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-emerald-500/40 cursor-pointer transition-colors">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
              isUniversal
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <span className="block text-xs font-bold text-white">
              Universal Part (Fits All / Most Two-Wheelers)
            </span>
            <span className="block text-[10.5px] text-slate-400">
              Enable for oils, bulbs, mirrors, grips, polish, or multi-fit accessories
            </span>
          </div>
        </div>

        <div className="relative inline-flex items-center shrink-0">
          <input
            type="checkbox"
            checked={isUniversal}
            onChange={(e) => onChangeUniversal(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-10 h-5.5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:bg-emerald-500 transition-colors relative">
            <span
              className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform ${
                isUniversal ? 'translate-x-4.5' : 'translate-x-0'
              }`}
            />
          </div>
        </div>
      </label>

      {/* Selected Bikes Chips Preview */}
      {safeSelected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 max-h-24 overflow-y-auto">
          {safeSelected.map((bike) => (
            <span
              key={bike}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-200 text-[11px] font-medium"
            >
              <span>{bike}</span>
              <button
                type="button"
                onClick={() => toggleBike(bike)}
                className="text-amber-300/70 hover:text-white"
                title={`Remove ${bike}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search + Brand Filter Pills */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter models (e.g. Splendor BS6, Activa 6G, Classic 350, Pulsar)..."
            className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-8 py-1.5 text-white text-xs focus:outline-none focus:border-amber-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', ...MASTER_BIKE_BRANDS.map((g) => g.brand)].map((brand) => {
            const group = MASTER_BIKE_BRANDS.find((g) => g.brand === brand);
            const selectedInBrand = group
              ? group.models.filter((m) => safeSelected.includes(`${brand} ${m}`)).length
              : 0;
            return (
              <button
                key={brand}
                type="button"
                onClick={() => setActiveBrandFilter(brand)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors border ${
                  activeBrandFilter === brand
                    ? 'bg-red-600 text-white border-red-500'
                    : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:text-white'
                }`}
              >
                <span>{brand}</span>
                {selectedInBrand > 0 && (
                  <span className="ml-1 px-1 py-0.2 rounded bg-black/30 text-amber-300 text-[10px]">
                    {selectedInBrand}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Brand Checkboxes */}
      <div className="max-h-56 overflow-y-auto space-y-2.5 pr-1">
        {filteredBrandGroups.map((group) => {
          const fullNames = group.models.map((m) => `${group.brand} ${m}`);
          const selectedCount = fullNames.filter((name) => safeSelected.includes(name)).length;
          const allSelected = fullNames.length > 0 && selectedCount === fullNames.length;

          return (
            <div
              key={group.brand}
              className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                <span className="text-[11px] font-extrabold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-1.5 h-3.5 bg-red-500 rounded-full" />
                  <span>{group.brand}</span>
                  {selectedCount > 0 && (
                    <span className="text-[10px] font-mono text-emerald-400">
                      ({selectedCount}/{group.models.length})
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => toggleWholeBrand(group.brand, group.models)}
                  className="text-[10.5px] font-bold text-sky-400 hover:text-sky-300"
                >
                  {allSelected ? 'Deselect All' : 'Select All'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                {group.models.map((model) => {
                  const fullName = `${group.brand} ${model}`;
                  const checked = safeSelected.includes(fullName);
                  return (
                    <label
                      key={fullName}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors select-none ${
                        checked
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 font-semibold'
                          : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBike(fullName)}
                        className="w-3.5 h-3.5 rounded bg-slate-900 border-slate-600 text-emerald-500 focus:ring-emerald-500 shrink-0"
                      />
                      <span className="truncate">{model}</span>
                      {checked && <Check className="w-3 h-3 text-emerald-400 ml-auto shrink-0" />}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}

        {filteredBrandGroups.length === 0 && (
          <p className="text-center text-slate-500 text-[11px] py-3">
            No preset models match &quot;{searchTerm}&quot;. You can add it below as a custom bike model.
          </p>
        )}
      </div>

      {/* Add Custom Bike Model */}
      <div className="flex gap-2 pt-1 border-t border-slate-800">
        <input
          type="text"
          value={customBikeInput}
          onChange={(e) => setCustomBikeInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustomBike();
            }
          }}
          placeholder="Add custom bike model (e.g. Jawa 42, Ola S1 Pro, Super Meteor 650)..."
          className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none focus:border-amber-500"
        />
        <button
          type="button"
          onClick={handleAddCustomBike}
          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 font-bold text-xs flex items-center gap-1 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Model</span>
        </button>
      </div>
    </div>
  );
};
