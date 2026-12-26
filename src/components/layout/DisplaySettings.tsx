'use client';

import Dialog from '@/components/ui/Dialog';
import { useDisplayPreferences } from '@/providers/DisplayPreferencesProvider';
export default function DisplaySettings({ onClose }: { onClose: () => void }) {
  const {
    textSize,
    rowSpacing,
    update
  } = useDisplayPreferences();
  return <Dialog title="Text size and spacing" onClose={onClose}>
      <fieldset className="display-setting"><legend>Text size</legend><div className="display-options">
        <label><input type="radio" name="text-size" checked={textSize === 'standard'} onChange={() => update({
              textSize: 'standard'
            })} />Standard</label>
        <label><input type="radio" name="text-size" checked={textSize === 'large'} onChange={() => update({
              textSize: 'large'
            })} />Large</label>
      </div></fieldset>
      <fieldset className="display-setting"><legend>Space between rows</legend><div className="display-options">
        <label><input type="radio" name="row-spacing" checked={rowSpacing === 'comfortable'} onChange={() => update({
              rowSpacing: 'comfortable'
            })} />Comfortable</label>
        <label><input type="radio" name="row-spacing" checked={rowSpacing === 'compact'} onChange={() => update({
              rowSpacing: 'compact'
            })} />Compact</label>
      </div></fieldset>
      <div className="dialog-footer"><button className="btn btn-sec" onClick={() => update({
          textSize: 'standard',
          rowSpacing: 'comfortable'
        })}>Reset</button><button className="btn btn-primary" onClick={onClose}>Done</button></div>
    </Dialog>;
}
