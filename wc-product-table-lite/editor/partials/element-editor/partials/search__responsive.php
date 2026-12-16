<div class="wcpt-editor-row-option">
  <label class="wcpt-element-note">
    <p>
      This responsive Search element pulls in the Search elements from your regular (laptop) navigation and shows them
      here on phones/tablets — outside the filter modal, at full width.
    </p>
    <p>
      The search elements printed by this element will use the settings from the Search elements in laptop
      navigation. Use the options below only if you want a different heading or placeholder on phones/tablets.
    </p>
    <p>
      When this element is present, the filter modal will not include a search box.
    </p>
  </label>
</div>

<div class="wcpt-editor-row-option">
  <label>Heading</label>
  <select wcpt-model-key="heading_mode">
    <option value="keep">Keep original</option>
    <option value="hide">Hide</option>
    <option value="change">Change</option>
  </select>
</div>

<div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="heading_mode"
  wcpt-condition-val="change">
  <label>Heading text</label>
  <input type="text" wcpt-model-key="heading" placeholder="Search">
</div>

<div class="wcpt-editor-row-option">
  <label>Placeholder</label>
  <select wcpt-model-key="placeholder_mode">
    <option value="keep">Keep original</option>
    <option value="change">Change</option>
  </select>
</div>

<div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="placeholder_mode"
  wcpt-condition-val="change">
  <label>Placeholder text</label>
  <input type="text" wcpt-model-key="placeholder" placeholder="Keywords...">
</div>