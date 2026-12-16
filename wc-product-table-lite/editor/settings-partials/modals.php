<div class="wcpt-toggle-options" wcpt-model-key="modals">
  <div class="wcpt-editor-light-heading wcpt-toggle-label">Filter modal on phones
    <?php echo wcpt_icon('chevron-down'); ?>
  </div>

  <div class="wcpt-editor-row-option">
    <label>
      Filter layout in popup
      <small>
        Default for Filter Modal elements set to “Global default”. Existing sites without a saved choice keep Dropdown.
      </small>
    </label>
    <select wcpt-model-key="filter_layout">
      <option value="dropdown">Dropdown</option>
      <option value="combobox">Combobox</option>
      <option value="split_view">Split view</option>
    </select>
    <small>Split view: filter names on the left, options on the right.</small>
  </div>

  <div class="wcpt-editor-row-option" wcpt-model-key="labels">
    <label style="font-weight: bold;">
      Labels
      <small>For multiple translations enter one per line like this:</small>
      <small style="line-height: 1.5;">
        Apply <br>
        en_US: Apply <br>
        fr_FR: Appliquer <br>
      </small>
      <small>
        Check WordPress locale codes <a href="https://wcproducttable.com/wordpress-locale-codes"
          target="_blank">here</a>
      </small>
    </label>

    <div class="wcpt-editor-row-option">
      <label>
        'Filters'
      </label>
      <textarea wcpt-model-key="filters"></textarea>
    </div>

    <div class="wcpt-editor-row-option">
      <label>
        'Sort'
      </label>
      <textarea wcpt-model-key="sort"></textarea>
    </div>

    <div class="wcpt-editor-row-option">
      <label>
        'Reset'
      </label>
      <textarea wcpt-model-key="reset"></textarea>
    </div>

    <div class="wcpt-editor-row-option">
      <label>
        'Apply'
      </label>
      <textarea wcpt-model-key="apply"></textarea>
    </div>

  </div>

  <!-- <div class="wcpt-editor-row-option" wcpt-model-key="style">

    <div class="" wcpt-model-key=".wcpt-nm-apply">

      <div class="wcpt-editor-row-option">
        <label>
          'Apply' background color
        </label>
        <input type="text" wcpt-model-key="background-color" />
      </div>

    </div>

  </div> -->
</div>