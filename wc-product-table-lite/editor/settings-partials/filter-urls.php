<div class="wcpt-toggle-options" wcpt-model-key="filter_urls" data-wcpt-anchor="filter_urls">
  <div class="wcpt-editor-light-heading wcpt-toggle-label">
    Readable filter URLs
    <?php wcpt_pro_badge(); ?>
    <?php echo wcpt_icon('chevron-down'); ?>
  </div>

  <div class="wcpt-editor-row-option">
    <label>
      Toggle clean URLs
      <small>
        Cleaner shareable links in the address bar, e.g.
        <code>?category=filters&amp;make=bmw&amp;sort=price-desc</code>
        instead of
        <code>?123_product_cat[0]=985&amp;123_attr_pa_vehicle-make[0]=1015&amp;…</code>.

      </small>
    </label>
    <?php wcpt_pro_radio('enabled', ' Enabled', 'enabled'); ?>
    <label><input type="radio" wcpt-model-key="enabled" value="disabled"> Disabled</label>
  </div>

  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="enabled"
    wcpt-condition-val="enabled">
    <label>
      Multi-select format
      <small>
        How multiple values for the same filter appear. Both formats are accepted when
        opening a link.
      </small>
    </label>
    <label><input type="radio" wcpt-model-key="multi_format" value="repeat"> Repeated keys
      (<code>brand=vishay&amp;brand=siemens</code>)</label>
    <label><input type="radio" wcpt-model-key="multi_format" value="comma"> Comma-separated
      (<code>brand=vishay,siemens</code>)</label>
  </div>

  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="enabled"
    wcpt-condition-val="enabled">
    <label>
      Parameter name aliases
      <small>
        Shorten long attribute names. One rule per line: <code>internal: public</code><br>
        Examples:<br>
        <code>pa_vehicle-make: make</code><br>
        <code>pa_vehicle-model: model</code><br>
        <code>product_brand: brand</code><br>
        Unlisted taxonomies still get an automatic short name (<code>pa_color</code> → <code>color</code>).
      </small>
    </label>
    <textarea wcpt-model-key="aliases"
      placeholder="pa_vehicle-make: make&#10;pa_vehicle-model: model&#10;product_brand: brand"></textarea>
  </div>

  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="enabled"
    wcpt-condition-val="enabled">
    <label>
      Table prefix
      <small>
        When more than one product table is on the page, prefixes keep filters from mixing
        (<code>wholesale_brand=vishay</code>). “Never” falls back to “only when multiple” on
        multi-table pages.
      </small>
    </label>
    <label><input type="radio" wcpt-model-key="prefix_mode" value="when_multiple"> Only when the page has more than one
      table</label>
    <label><input type="radio" wcpt-model-key="prefix_mode" value="always"> Always prefix with the table slug</label>
    <label><input type="radio" wcpt-model-key="prefix_mode" value="never"> Never prefix</label>
  </div>

  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="enabled"
    wcpt-condition-val="enabled">
    <label>
      Include sort in the URL
      <small>
        When enabled, non-default sort appears as <code>sort=price-desc</code>. The table’s
        default sort is omitted to keep links short.
      </small>
    </label>
    <label><input type="radio" wcpt-model-key="include_sort" value="on"> Enabled</label>
    <label><input type="radio" wcpt-model-key="include_sort" value="off"> Disabled</label>
  </div>

  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="enabled"
    wcpt-condition-val="enabled">
    <label>
      Legacy URL handling
      <small>What to do when someone opens an old <code>{tableId}_…</code> filter link.</small>
    </label>
    <label><input type="radio" wcpt-model-key="legacy" value="tidy"> Silently tidy with replaceState
      (recommended)</label>
    <label><input type="radio" wcpt-model-key="legacy" value="redirect"> 301 redirect to the readable form</label>
    <label><input type="radio" wcpt-model-key="legacy" value="leave"> Leave old links alone until the shopper filters
      again</label>
  </div>
</div>