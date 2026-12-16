if (typeof wcpt === "undefined") {
  var wcpt = {
    controller: {},
    data: {},
  };
}

jQuery(function ($) {
  var controller = wcpt.controller,
    data = wcpt.data;

  // Legacy / auto-source: normalize attribute generator order.
  (function normalize_attribute_generator_order() {
    if (!data || !data.columns) {
      return;
    }
    $.each(["laptop", "tablet", "phone"], function (i, device) {
      if (!$.isArray(data.columns[device])) {
        return;
      }
      $.each(data.columns[device], function (j, column) {
        if (
          !column ||
          column.type !== "attribute_column_generator" ||
          !column.generator_settings
        ) {
          return;
        }
        var settings = column.generator_settings;
        if (settings.attribute_order === "most_used") {
          settings.attribute_order = "alphabetic";
        }
        // Auto-generated columns always use alphabetic order.
        if (
          !settings.attribute_source ||
          settings.attribute_source === "auto"
        ) {
          settings.attribute_order = "alphabetic";
        }
      });
    });
  })();

  /* handler functions */

  // update table title/name
  controller.update_table_title = function () {
    var $this = $(this),
      new_title = $this.val();

    wcpt.data.title = new_title;
    $('.wcpt-editor-save-table [name="title"]').val(new_title);
  };

  // copy shortcode
  controller.copy_shortcode = function () {
    var $this = $(this);
    $this.siblings("input").select();
    document.execCommand("copy");
    $this.children(".wcpt-sc-display-copy-button-icon").hide();
    $this.children(".wcpt-sc-display-copy-button-success").show();
    setTimeout(function () {
      $this.children(".wcpt-sc-display-copy-button-success").hide();
      $this.children(".wcpt-sc-display-copy-button-icon").show();
    }, 1000);
  };

  // switch editor tabs
  controller.switch_editor_tabs = function () {
    var $this = $(this),
      tab = $this.attr("data-wcpt-tab"),
      $labels = $this.siblings(".wcpt-tab-label"),
      $trigger_container = $this.closest(".wcpt-tab-triggers"),
      $contents = $trigger_container.length
        ? $trigger_container.siblings(".wcpt-tab-content")
        : $this.closest(".wcpt-editor").find(".wcpt-tab-content"),
      $target_content = $contents.filter("[data-wcpt-tab=" + tab + "]"),
      active_class = "active";

    $labels.removeClass(active_class);
    $this.addClass(active_class);

    $contents.removeClass(active_class);
    $target_content.addClass(active_class);

    window.location.hash = tab;
  };

  // toggle sub categories
  controller.toggle_sub_categories = function () {
    var $this = $(this);
    $this.parent().toggleClass("wcpt-show-sub-categories");
  };

  // auto select on click
  controller.auto_select_on_click = function () {
    var node = this;
    if (document.body.createTextRange) {
      const range = document.body.createTextRange();
      range.moveToElementText(node);
      range.select();
    } else if (window.getSelection) {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(node);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  };

  // // checklist
  // //-- saved
  // $('body').on('wcpt_save', function(){
  //   $('[data-wcpt-ck="saved"]').addClass('wcpt-done');
  // })
  // //-- query_selected
  // $('body').on('change', '.wcpt-editor > [wcpt-model-key="query"]', function(){
  //   if(
  //     ( typeof wcpt.data.query.category !== 'undefined' && wcpt.data.query.category.length ) ||
  //     wcpt.data.query.ids ||
  //     wcpt.data.query.skus
  //   ){
  //     $('[data-wcpt-ck="query_selected"]').addClass('wcpt-done');
  //   }else{
  //     $('[data-wcpt-ck="query_selected"]').removeClass('wcpt-done');
  //   }
  // })
  // //-- column_element_created
  // $('body').on('change', '.wcpt-editor > [wcpt-model-key="columns"]', function(){
  //   var column_element_created = false;
  //   if( wcpt.data.columns.laptop.length ){
  //     $.each(wcpt.data.columns.laptop, function(i_col, col){
  //       // heading content element
  //       if( col.heading.content[0].elements.length ){
  //         column_element_created = true;
  //         return false;
  //       }
  //       // cell template[row] element
  //       $.each(col.cell.template, function( i_row, row ){
  //         if( row.elements.length ){
  //           column_element_created = true;
  //           return false;
  //         }
  //       })
  //     })
  //   }

  //   if(  column_element_created ){
  //     $('[data-wcpt-ck="column_element_created"]').addClass('wcpt-done');
  //   }else{
  //     $('[data-wcpt-ck="column_element_created"]').removeClass('wcpt-done');
  //   }
  // })

  // save JSON data to server

  controller.save_data = function (e) {
    e.preventDefault();

    // ensure change is triggered on any focused input
    var $focused_input = $("input:focus, textarea:focus, select:focus");
    if ($focused_input.length && $focused_input.attr("wcpt-model-key")) {
      $focused_input.trigger("change");
    }

    // Element lightbox edits update lightbox wcpt-data immediately, but the
    // block-editor model only syncs on lightbox "change" (normally on close).
    // Flush open lightboxes so Save / Cmd+S persist the latest labels & settings.
    $(".wcpt-block-editor-lightbox-screen").trigger("change");

    $("body").trigger("wcpt_save");

    data.version = window.wcpt_version;

    var $this = $(this), // form
      post_id = $this.find("input[name='post_id']").val(),
      title = $this.find("input[name='title']").val(),
      nonce = $this.find("input[name='nonce']").val(),
      json_data = JSON.stringify(data),
      $button = $this.find(".wcpt-save"),
      action = $this.attr("action");

    // Snapshot the "clean" baseline for what we're about to send, but only apply
    // it once the server confirms the save succeeded (see success handler). This
    // keeps the unsaved-changes warning intact if the save fails.
    var comparable_snapshot = window.wcpt_comparable_settings_json
      ? window.wcpt_comparable_settings_json()
      : json_data;

    if (!$this.hasClass("wcpt-saving")) {
      $.ajax({
        type: "POST",
        url: ajaxurl,

        beforeSend: function () {
          $this.addClass("wcpt-saving");
          $button.addClass("disabled");
        },

        data: {
          action: action,
          wcpt_post_id: post_id,
          wcpt_title: title,
          wcpt_nonce: nonce,
          wcpt_data: json_data,
        },

        success: function (data) {
          $this.removeClass("wcpt-saving");
          $button.removeClass("disabled");

          $this.addClass("wcpt-saved");
          setTimeout(function () {
            $this.removeClass("wcpt-saved");
          }, 1000);

          // success
          if (typeof data == "string" && -1 !== data.indexOf("success")) {
            // mark the page clean only after a confirmed successful save
            window.wcpt_last_saved_data_json = comparable_snapshot;
            window.wcpt_user_interacted = false;
            console.log(data);

            // failure
          } else {
            alert(data);
          }
        },
      });
    }
  };

  /* dynamic input wrapper */

  controller.open_dynamic_input_wrapper = function () {
    var $input = $(this);

    if ($input.attr("data-wcpt-diw-disabled")) {
      return;
    }

    if (
      $input.parent().hasClass("wcpt-diw") ||
      $input.hasClass("wcpt-diw--disabled")
    ) {
      return;
    }

    var prev_style = $input.attr("style"),
      style = { width: $input.outerWidth() };

    $.each(
      [
        "float",
        "margin",
        "top",
        "right",
        "bottom",
        "left",
        "border-width",
        "border-radius",
      ],
      function (key, prop) {
        style[prop] = $input.css(prop);
      },
    );

    if ($input.css("position") == "absolute") {
      style["position"] = "absolute";
    }

    var $wrap = $('<div class="wcpt-diw">');
    $wrap.css(style);
    $input.wrap($wrap);

    $input.focus();

    $("body").on(
      "blur mousedown keydown",
      controller.close_dynamic_input_wrapper,
    );

    $input.after('<div class="wcpt-diw-tray">');
    var $tray = $input.next(".wcpt-diw-tray");

    if (
      $input.attr("wcpt-model-key").indexOf("color") !== -1 ||
      $input.attr("wcpt-model-key") == "background" ||
      $input.attr("wcpt-model-key") == "fill"
    ) {
      $tray.append('<input type="color">');
      $tray.css({ height: 0 });
      var $color = $tray.find('input[type="color"]');

      $color.spectrum({
        color: $input.val(),
        flat: true,
        allowEmpty: true,
        showAlpha: true,
        preferredFormat: "rgba",
        clickoutFiresChange: true,
        showInput: false,
        showButtons: false,
        move: function (color) {
          $input.val(color.toRgbString()).change();
        },
      });
    }
  };

  controller.close_dynamic_input_wrapper = function (e) {
    var $origin = $(e.target),
      $wrap = $origin.closest(".wcpt-diw");

    if (!$wrap.length) {
      $(".wcpt-diw").each(function () {
        var $this = $(this),
          $input = $this.children("input");

        $this.replaceWith($input);
        $("body").off(
          "blur mousedown keydown",
          controller.close_dynamic_input_wrapper,
        );

        $input.change();
      });
    }
  };

  /* increase/decrease number with arrow keys */
  $("body").on("keydown", "input[wcpt-model-key]", function (e) {
    if (!e.key || -1 === $.inArray(e.key, ["ArrowUp", "ArrowDown"])) {
      return;
    }

    var model_key = $(this).attr("wcpt-model-key");

    if (
      -1 ===
        $.inArray(model_key, [
          "font-size", // permitted
          "custom_zoom_scale",
          "line-height",
          "letter-spacing",
          "stroke-width",
          "top",
          "left",
          "right",
          "bottom",
          "width",
          "max-width",
          "min-width",
          "height",
          "max-height",
          "min-height",
          "outline-radius",
          "outline-width",
          "border-radius",
          "border-width",
          "border-left-width",
          "border-right-width",
          "border-top-width",
          "border-bottom-width",
          "border-spacing",
          "divider-border-width",
          "padding",
          "padding-left",
          "padding-right",
          "padding-top",
          "padding-bottom",
          "section-padding",
          "section-padding-left",
          "section-padding-right",
          "section-padding-top",
          "section-padding-bottom",
          "margin",
          "margin-left",
          "margin-right",
          "margin-top",
          "margin-bottom",
          "gap",
          "row_gap",
          "--wcpt-list-row-border-width",
          "--wcpt-list-row-between-column-border-width",
          "--wcpt-list-row-border-radius",
          "--wcpt-list-row-gap",
          "--wcpt-list-row-box-shadow-x-offset",
          "--wcpt-list-row-box-shadow-y-offset",
          "--wcpt-list-row-box-shadow-blur-radius",
          "--wcpt-list-row-box-shadow-spread-radius",
          "--wcpt-list-row-box-shadow-color",
        ]) &&
      !model_key.includes("size") &&
      !model_key.includes("thickness") &&
      !model_key.includes("gap") &&
      !model_key.includes("width") &&
      !model_key.includes("padding") &&
      !model_key.includes("height") &&
      !model_key.includes("radius")
    ) {
      return;
    }

    if (!e.target.value) {
      e.target.value = "0px";
    }

    var suffix = e.target.value.slice(-2),
      val = e.target.value;

    if (val.length > 2 && isNaN(suffix)) {
      val = val.substring(0, val.length - 2);
    } else {
      suffix = "";
    }

    var is_float = !((parseInt(val) + "").length === (val + "").length);

    if (e.key == "ArrowUp") {
      e.target.value = (val * 10 + (is_float ? 1 : 10)) / 10;
    } else if (e.key == "ArrowDown") {
      e.target.value = (val * 10 - (is_float ? 1 : 10)) / 10;
    }

    var min = e.target.min,
      max = e.target.max,
      non_negative_props = [
        "width",
        "height",
        "size",
        "gap",
        "spacing",
        "thickness",
        "radius",
        "padding",
      ];

    if (
      non_negative_props.some(function (prop) {
        return model_key.includes(prop);
      })
    ) {
      if (e.target.value < 0) {
        e.target.value = 0;
      }
    }

    if (min && e.target.value < min) {
      e.target.value = min;
    }

    if (max && e.target.value > max) {
      e.target.value = max;
    }

    // convert '2' back to float: '2.0'
    val = e.target.value;
    if (is_float) {
      if ((parseInt(val) + "").length === (val + "").length) {
        // float turned to int, let's fix this
        e.target.value = e.target.value + ".0";
      }
    }

    e.target.value += suffix;
  });

  /* attach event handlers */

  $("body").on(
    "click",
    ".wcpt-sc-display-copy-button",
    controller.copy_shortcode,
  );

  // dismiss layout-ready notice (blank tables and presets)
  $("body").on("click", ".wcpt-table-ready-message__dismiss", function () {
    var $btn = $(this);
    var $msg = $btn.closest(".wcpt-table-ready-message");
    var postId = $msg.attr("data-post-id");
    if (
      !postId ||
      typeof wcptEditor === "undefined" ||
      !wcptEditor.dismissTableReadyNonce
    ) {
      return;
    }
    $btn.prop("disabled", true);
    $.post(typeof ajaxurl !== "undefined" ? ajaxurl : wcptEditor.ajaxUrl, {
      action: "wcpt_dismiss_table_ready_message",
      post_id: postId,
      nonce: wcptEditor.dismissTableReadyNonce,
    })
      .done(function (res) {
        if (res && res.success) {
          $msg.slideUp();
        } else {
          $btn.prop("disabled", false);
        }
      })
      .fail(function () {
        $btn.prop("disabled", false);
      });
  });

  // toggle helpful doc sub topics
  $("body").on(
    "click",
    ".wcpt-table-ready-message__subtopics-toggle",
    function () {
      var $btn = $(this);
      var $list = $btn
        .closest(".wcpt-table-ready-message__edit-guide")
        .find(".wcpt-table-ready-message__subtopics");
      var expanded = $btn.attr("aria-expanded") === "true";
      $btn.attr("aria-expanded", expanded ? "false" : "true");
      $btn.text(
        expanded ? $btn.attr("data-show-label") : $btn.attr("data-hide-label"),
      );
      $list.slideToggle(150);
    },
  );

  // switch editor tabs
  $("body").on("click", ".wcpt-tab-label", controller.switch_editor_tabs);

  // title
  $("body").on("keyup", ".wcpt-table-title", controller.update_table_title);

  // toggle sub categories
  $("body").on(
    "click",
    ".wcpt-toggle-sub-categories",
    controller.toggle_sub_categories,
  );

  // dynamic input wrapper
  $("body").on(
    "focus",
    'input[type="text"][wcpt-model-key], input[type="number"][wcpt-model-key]',
    controller.open_dynamic_input_wrapper,
  );

  // auto select
  $("body").on(
    "click",
    ".wcpt-auto-select-on-click",
    controller.auto_select_on_click,
  );

  // data hook up
  dominator_ui.init($(".wcpt-editor, .wcpt-settings"), data);

  // Auto attribute columns always use alphabetic order.
  $("body").on(
    "change",
    '.wcpt-column-settings [wcpt-model-key="attribute_source"]',
    function () {
      if ($(this).val() !== "auto" || !$(this).is(":checked")) {
        return;
      }
      var $settings = $(this).closest('[wcpt-model-key="generator_settings"]');
      if (!$settings.length) {
        return;
      }
      var settings_data = $settings.data("wcpt-data") || {};
      if (settings_data.attribute_order === "alphabetic") {
        return;
      }
      settings_data.attribute_order = "alphabetic";
      $settings
        .find('[wcpt-model-key="attribute_order"][value="alphabetic"]')
        .prop("checked", true)
        .trigger("change");
    },
  );

  // Serialize the model for the "unsaved changes" comparison, excluding keys that
  // are managed outside the settings form and can change on their own at load.
  // `pro_license_v2` is populated/refreshed by its own React licensing widget
  // (which, for example, normalizes the product name casing) and is persisted via
  // that widget's own actions — so a load-time rewrite of it must not make the
  // page look "dirty".
  window.wcpt_comparable_settings_json = function () {
    var clone;
    try {
      clone = JSON.parse(JSON.stringify(data));
    } catch (err) {
      return JSON.stringify(data);
    }
    delete clone.pro_license_v2;
    return JSON.stringify(clone);
  };

  // Capture the "clean" baseline AFTER dominator_ui.init has run. init/set_data
  // normalizes the model on load (e.g. adds empty [] arrays for absent
  // checkbox/radio groups), which mutates `data`. Snapshotting before init made
  // the page look permanently "dirty" and always prompted about unsaved changes.
  window.wcpt_last_saved_data_json = window.wcpt_comparable_settings_json();

  // Also require a genuine user interaction before we treat the page as dirty.
  // init/set_data (and some widgets) can normalize the model on load without any
  // user action; those never fire input/change events, so this flag stays false
  // until the user actually edits a control. This prevents the "unsaved changes"
  // prompt from appearing when nothing was really changed.
  window.wcpt_user_interacted = false;
  // Bind at the container level: input/change events bubble up here from any
  // control, and structural row edits (add/remove/move) also dispatch a bubbling
  // `change` via dominator_ui.reindex_rows — so both field edits and structural
  // changes flip this flag, while load-time normalization (which fires no such
  // events, and happens before this handler is attached) does not. Ignore events
  // from the self-managed license widget, which fires a programmatic `change`
  // while re-rendering its rows on load.
  $(".wcpt-editor, .wcpt-settings").on("input change", function (e) {
    if ($(e.target).closest('[wcpt-model-key="pro_license_v2"]').length) {
      return;
    }
    window.wcpt_user_interacted = true;
  });

  // style device tabs (laptop / tablet / phone / navigation)
  $(".wcpt-style-device-tabs").wcpt_tabs();

  function wcpt_is_active_style_input($input) {
    var key = $input.attr("wcpt-model-key"),
      $parent = $input.data("wcpt-parent"),
      parent_data =
        $parent && $parent.length ? $parent.data("wcpt-data") : false,
      value =
        parent_data &&
        !Array.isArray(parent_data) &&
        typeof parent_data[key] !== "undefined"
          ? parent_data[key]
          : undefined;

    if (
      typeof value === "undefined" ||
      $input.attr("data-wcpt-exclude-from-count") ||
      $input.closest("[wcpt-disabled]").length ||
      !key
    ) {
      return false;
    }

    if ($input.is(":checkbox")) {
      return !!value;
    }

    if ($input.is(":radio")) {
      return $input.is(":checked") && value === $input.val();
    }

    return value !== "" && value !== null;
  }

  function wcpt_refresh_style_active_counts($scope) {
    var active_html_class = "wcpt-editor-active-option",
      $style_scope =
        $scope && $scope.length ? $scope : $(".wcpt-editor-tab-style");

    $(".wcpt-toggle-options", $style_scope).each(function () {
      var $toggle = $(this),
        $label = $toggle.children(".wcpt-toggle-label").first(),
        total_used = 0;

      $label.find(".wcpt-editor-active-props-count").remove();
      $("input, select, textarea", $toggle).removeClass(active_html_class);

      $("input, select, textarea", $toggle).each(function () {
        var $input = $(this);

        if (wcpt_is_active_style_input($input)) {
          ++total_used;
          $input.addClass(active_html_class);
        }
      });

      if (total_used) {
        $label.append(
          `<span class="wcpt-editor-active-props-count" title="Number of active options">${total_used} option${
            total_used > 1 ? "s" : ""
          } used</span>`,
        );
      }
    });

    // blue dots on device style tabs (exclude inherit option)
    $(".wcpt-style-device-tabs", $style_scope).each(function () {
      var $tabs = $(this);

      $tabs
        .children(".wcpt-tab-triggers")
        .children(".wcpt-tab-trigger")
        .each(function () {
          var $trigger = $(this),
            device = $trigger.attr("data-wcpt-style-device"),
            $panel = $tabs.children(
              '.wcpt-tab-content[data-wcpt-device="' + device + '"]',
            ),
            total_used = 0;

          $trigger.children(".wcpt-editor-active-props-count").remove();

          if (!$panel.length) {
            return;
          }

          $("input, select, textarea", $panel)
            .not(
              ".wcpt-inheritance-option input, .wcpt-inheritance-option select, .wcpt-inheritance-option textarea",
            )
            .each(function () {
              if (wcpt_is_active_style_input($(this))) {
                ++total_used;
              }
            });

          if (total_used) {
            $trigger.append(
              '<span class="wcpt-editor-active-props-count" title="' +
                total_used +
                " option" +
                (total_used > 1 ? "s" : "") +
                ' used"></span>',
            );
          }
        });
    });
  }

  wcpt_refresh_style_active_counts();

  // other toggle
  $("body").on("click", ".wcpt-toggle-label", function (e) {
    if ($(e.target).closest("a").length) {
      return;
    }

    var $this = $(this),
      $section = $this.closest(".wcpt-toggle-options"),
      toggle_anchor =
        $section.attr("wcpt-model-key") || $section.attr("data-wcpt-anchor");

    $section.toggleClass("wcpt-open");
    if (toggle_anchor && $section.parent().hasClass("wcpt-settings")) {
      window.location.hash = toggle_anchor;
    }
  });

  // toggle option rows
  $("body").on("click", ".wcpt-editor-row-handle", function (e) {
    var $target = $(e.target),
      $row = $target.closest(".wcpt-editor-row");
    if (
      !$target.closest(".wcpt-editor-row-no-toggle").length &&
      $target.closest(".wcpt-editor-row-handle-data, .wcpt-editor-row-toggle")
        .length
    ) {
      $row.toggleClass("wcpt-editor-row-toggle-opened");
    }
  });

  // toggle
  $("body").on("click", ".wcpt-toggle", function (e) {
    e.preventDefault();
    var $toggle = $(this),
      $trigger = $("> .wcpt-toggle-trigger", $toggle);

    // clicked on trigger
    if ($(e.target).closest($trigger).length) {
      $toggle.toggleClass("wcpt-toggle-on wcpt-toggle-off");
    }

    // click outside
    $("body")
      .off("click.wcpt_toggle_close")
      .one("click.wcpt_toggle_close", function (e) {
        if ($(e.target).closest($toggle).length) {
          return;
        } else {
          $toggle.removeClass("wcpt-toggle-on").addClass("wcpt-toggle-off");
        }
      });

    $toggle
      .find("a")
      .off("click.wcpt_toggle_link")
      .on("click.wcpt_toggle_link", function (e) {
        window.open(this.href, "_blank");
      });
  });

  // resume editor tab / settings section
  if (window.location.hash) {
    $(
      '[data-wcpt-tab="' + window.location.hash.substr(1) + '"].wcpt-tab-label',
    ).trigger("click");
    $(
      '.wcpt-settings > [wcpt-model-key="' +
        window.location.hash.substr(1) +
        '"] > .wcpt-toggle-label, .wcpt-settings > [data-wcpt-anchor="' +
        window.location.hash.substr(1) +
        '"] > .wcpt-toggle-label',
    ).trigger("click");
  }

  // scroll to section
  if ($("body").hasClass("wc_product_table_page_wcpt-settings")) {
    var $section = $(
      '[data-wcpt-anchor="' + window.location.hash.substr(1) + '"]',
    );
    if ($section.length) {
      $section[0].scrollIntoView({ behavior: "smooth" });
    }
  }

  // submit
  // -- button click
  $("body").on("submit", ".wcpt-save-data", controller.save_data);
  // -- keyboard: Ctrl/Cmd + s
  $(window).bind("keydown", function (e) {
    if (
      (e.ctrlKey || e.metaKey) &&
      String.fromCharCode(e.which).toLowerCase() === "s"
    ) {
      e.preventDefault();
      $(".wcpt-save-data").submit();
    }
  });

  // floating save button
  if ($(".wcpt-editor, .wcpt-settings").length) {
    $(window).on("scroll", wcpt_maybe_float_save_button);
    $("body").on("click", ".wcpt-toggle-options", wcpt_maybe_float_save_button);
    wcpt_maybe_float_save_button();
  }

  $("body").on(
    "change keyup",
    ".wcpt-editor-tab-style .wcpt-toggle-options input, .wcpt-editor-tab-style .wcpt-toggle-options select, .wcpt-editor-tab-style .wcpt-toggle-options textarea",
    function () {
      wcpt_refresh_style_active_counts(
        $(this).closest(".wcpt-editor-tab-style"),
      );
    },
  );

  function wcpt_maybe_float_save_button() {
    var $save_button = $(".wcpt-editor-save-table");
    if (
      window.scrollY + window.innerHeight <
      $save_button.parent().offset().top
    ) {
      $save_button.addClass("wcpt-editor-save-table--floating");
    } else {
      $save_button.removeClass("wcpt-editor-save-table--floating");
    }
  }

  // column device tabs

  // -- click tab
  $("body").on(
    "click",
    ".wcpt-editor-tab-columns__device-tabs__triggers__item",
    function (e) {
      var $panel = $(this),
        device = $panel.attr("data-wcpt-device");

      device_tabs__set_state({
        device: device,
      });
    },
  );

  // -- scroll top
  var $scroll_to_top = $(
    ".wcpt-editor-tab-columns__device-tabs__scroll-to-top",
  );

  // -- -- display it after 800px scroll
  $(window).on("scroll", function () {
    if (window.scrollY > 800) {
      $scroll_to_top.addClass(
        "wcpt-editor-tab-columns__device-tabs__scroll-to-top--visible",
      );
    } else {
      $scroll_to_top.removeClass(
        "wcpt-editor-tab-columns__device-tabs__scroll-to-top--visible",
      );
    }
  });

  // -- -- scroll up on click
  $scroll_to_top.on("click", function (e) {
    e.preventDefault();

    var $page_title = $(".wcpt-page-title"),
      scroll_top =
        $page_title.offset().top - $("#wpadminbar").outerHeight() - 20;

    $("html, body").stop().animate(
      {
        scrollTop: scroll_top,
      },
      300,
      "swing",
    );
  });

  // -- column view mode radio option (tabs = focus mode, all = show together)
  $('[name="wcpt-column-view-mode"]').on("change", function () {
    var mode = $('[name="wcpt-column-view-mode"]:checked').val();
    device_tabs__set_state({
      focus_mode: mode === "tabs",
      device: "laptop",
    });
  });

  // -- collapse / expand column view mode options
  $("body").on(
    "click",
    ".wcpt-editor-tab-columns__view-mode-toggle",
    function (e) {
      // Keep tooltip clicks from toggling the panel closed/open unexpectedly.
      if ($(e.target).closest(".wcpt-tooltip, .wcpt-editor-tooltip").length) {
        return;
      }

      var $wrapper = $(this).closest(
          ".wcpt-editor-tab-columns__show-all-columns-wrapper",
        ),
        is_open = $wrapper.hasClass(
          "wcpt-editor-tab-columns__show-all-columns-wrapper--open",
        );

      $wrapper.toggleClass(
        "wcpt-editor-tab-columns__show-all-columns-wrapper--open",
        !is_open,
      );
      $(this).attr("aria-expanded", is_open ? "false" : "true");
    },
  );

  // -- column links
  $("body").on(
    "click",
    ".wcpt-editor-tab-columns__device-tabs__panels__item a",
    function (e) {
      e.preventDefault();

      var $this = $(this),
        column_index = $this.attr("data-wcpt-index");

      // + add column button
      if ($this.is('[data-wcpt-index="add"]')) {
        var $tabs = device_tabs__get_container(),
          tabs_state = device_tabs__get_state($tabs),
          $device_container = device_tabs__get_device_column_settings_container(
            tabs_state.device,
          );

        // click editor > columns > device > + add column
        $(">.wcpt-button", $device_container).click();

        // regular column button
      } else {
        device_tabs__set_state({
          column_index: column_index,
        });
      }
    },
  );

  // -- remove focus mode html classes from editor > columns > ...
  function device_tabs__editor_remove_focus_mode_html_classes() {
    $.each(
      [
        // editor > columns tab
        "wcpt-editor-tab-columns--focus-mode",
        // editor > columns tab > device container
        "wcpt-editor-device-columns-container--focused",
        // editor > columns tab > device container > column settings
        "wcpt-column-settings--focused",
        "wcpt-column-settings--reveal-anim",
        // tabs > device panel > column button
        "wcpt-editor-tab-columns__device-tabs__column-link--focused",
        "wcpt-child-column-link-selected",
      ],
      function (index, html_class) {
        $("." + html_class).removeClass(html_class);
      },
    );

    // Restore scroll-mode titles for the shared move controls.
    $(".wcpt-column-settings [wcpt-move-up]").attr("title", "Move up");
    $(".wcpt-column-settings [wcpt-move-down]").attr("title", "Move down");
    $(".wcpt-editor-tab-columns__device-tabs").data(
      "wcpt-skip-column-reveal",
      false,
    );
  }

  // set the state and view for the tabs
  function device_tabs__set_state(request_state, $tabs) {
    if (!$tabs) {
      $tabs = $(".wcpt-editor-tab-columns__device-tabs");
    }

    var prev_state = device_tabs__get_state($tabs),
      new_state = device_tabs__get_valid_new_state(
        request_state,
        prev_state,
        $tabs,
      );

    // render state: manage html classes
    // -- focus_mode state
    device_tabs__render_focus_mode_state(new_state, prev_state, $tabs);

    // -- device state
    device_tabs__render_device_panel_state(new_state, prev_state, $tabs);

    // -- column_index state
    device_tabs__render_column_buttons_state(new_state, prev_state, $tabs);

    // -- scroll
    device_tabs__manage_scroll(request_state, new_state, prev_state, $tabs);

    // save state
    $tabs.data("wcpt_tab_state", new_state);
  }

  // return valid new state
  function device_tabs__get_valid_new_state(request_state, prev_state, $tabs) {
    // extending prev state ensures all required props are included
    var _new_state = $.extend({}, prev_state, request_state);

    // switch to first column index if device was changed
    _new_state = device_tabs__maybe_switch_to_first_column(
      _new_state,
      prev_state,
    );

    // validate column index
    var valid_max_column_index = device_tabs__get_device_column_count(
      _new_state.device,
      $tabs,
    );

    if (_new_state.column_index >= valid_max_column_index) {
      _new_state.column_index = null;
    }

    return _new_state;
  }

  window.device_tabs__set_state = device_tabs__set_state;

  var device_tabs__column_presets = [
    {
      label: "Title",
      action: "title",
      elementType: "title",
      columnName: "title",
      headingText: "Title",
    },
    {
      label: "Product image",
      action: "product-image",
      elementType: "product_image",
      columnName: "image",
      headingText: "Image",
    },
    {
      label: "Price",
      action: "price",
      elementType: "price",
      columnName: "price",
      headingText: "Price",
    },
    {
      label: "Quantity input",
      action: "quantity",
      elementType: "quantity",
      columnName: "quantity",
      headingText: "Quantity",
    },
    {
      label: "Add to cart button",
      action: "cart-button",
      elementType: "add_to_cart_button",
      columnName: "add to cart",
      headingText: "Add to cart",
    },
    {
      label: "Add to cart checkbox",
      action: "checkbox",
      elementType: "checkbox",
      columnName: "checkbox",
      headingText: "",
    },
    {
      label: "Custom field",
      action: "custom-field",
      elementType: "custom_field",
      columnName: "custom field",
      headingText: "Custom field",
    },
    {
      label: "Variation selector",
      action: "variation-selector",
      elementType: "select_variation",
      columnName: "variation",
      headingText: "Variation",
    },
    {
      label: "Category",
      action: "category",
      elementType: "category",
      columnName: "category",
      headingText: "Category",
    },
    {
      label: "Availability",
      action: "availability",
      elementType: "availability",
      columnName: "availability",
      headingText: "Availability",
    },
    {
      label: "Brand",
      action: "brand",
      elementType: "brand",
      columnName: "brand",
      headingText: "Brand",
    },
    {
      label: "Sub total calculator",
      action: "total",
      elementType: "total",
      columnName: "total",
      headingText: "Total",
    },
    {
      label: "Rating",
      action: "rating",
      elementType: "rating",
      columnName: "rating",
      headingText: "Rating",
    },
    {
      label: "Short description",
      action: "short-description",
      elementType: "short_description",
      columnName: "description",
      headingText: "Description",
    },
    {
      label: "Content",
      action: "content",
      elementType: "content",
      columnName: "content",
      headingText: "Content",
    },
    {
      label: "SKU",
      action: "sku",
      elementType: "sku",
      columnName: "sku",
      headingText: "SKU",
    },
    {
      label: "Stock",
      action: "stock",
      elementType: "stock",
      columnName: "stock",
      headingText: "Stock",
    },
    {
      label: "Tags",
      action: "tags",
      elementType: "tags",
      columnName: "tags",
      headingText: "Tags",
    },
    {
      label: "Attribute",
      action: "attribute",
      elementType: "attribute",
      columnName: "attribute",
      headingText: "Attribute",
    },
    {
      label: "Taxonomy",
      action: "taxonomy",
      elementType: "taxonomy",
      columnName: "taxonomy",
      headingText: "Taxonomy",
    },
    {
      label: "Gallery",
      action: "gallery",
      elementType: "gallery",
      columnName: "gallery",
      headingText: "Gallery",
    },
    {
      label: "On sale",
      action: "on-sale",
      elementType: "on_sale",
      columnName: "on sale",
      headingText: "On sale",
    },
    {
      label: "Product link",
      action: "product-link",
      elementType: "product_link",
      columnName: "product link",
      headingText: "Product link",
    },
    {
      label: "Product ID",
      action: "product-id",
      elementType: "product_id",
      columnName: "product id",
      headingText: "Product ID",
    },
    {
      label: "Date",
      action: "date",
      elementType: "date",
      columnName: "date",
      headingText: "Date",
    },
    {
      label: "Download button",
      action: "download-button",
      elementType: "download_button",
      columnName: "download",
      headingText: "Download",
    },
    {
      label: "Link button",
      action: "link-button",
      elementType: "link_button",
      columnName: "link",
      headingText: "Link",
    },
    {
      label: "Button",
      action: "button",
      elementType: "button",
      columnName: "button",
      headingText: "Button",
    },
    {
      label: "Cart form",
      action: "cart-form",
      elementType: "cart_form",
      columnName: "cart form",
      headingText: "Cart form",
    },
    {
      label: "Dimensions",
      action: "dimensions",
      elementType: "dimensions",
      columnName: "dimensions",
      headingText: "Dimensions",
    },
    {
      label: "Weight",
      action: "weight",
      elementType: "weight",
      columnName: "weight",
      headingText: "Weight",
    },
    {
      label: "Height",
      action: "height",
      elementType: "height",
      columnName: "height",
      headingText: "Height",
    },
    {
      label: "Width",
      action: "width",
      elementType: "width",
      columnName: "width",
      headingText: "Width",
    },
    {
      label: "Length",
      action: "length",
      elementType: "length",
      columnName: "length",
      headingText: "Length",
    },
    {
      label: "Author",
      action: "author",
      elementType: "author",
      columnName: "author",
      headingText: "Author",
    },
    {
      label: "Position number",
      action: "position-number",
      elementType: "position_number",
      columnName: "position",
      headingText: "#",
    },
    {
      label: "Line separator",
      action: "line-separator",
      elementType: "line_separator",
      columnName: "separator",
      headingText: "",
    },
    {
      label: "Shortcode",
      action: "shortcode",
      elementType: "shortcode",
      columnName: "shortcode",
      headingText: "Shortcode",
    },
  ];

  var device_tabs__pro_column_element_types = {
    checkbox: 1,
    select_variation: 1,
    availability: 1,
    total: 1,
    taxonomy: 1,
    gallery: 1,
    on_sale: 1,
    download_button: 1,
    cart_form: 1,
    dimensions: 1,
    weight: 1,
    height: 1,
    width: 1,
    length: 1,
    author: 1,
    position_number: 1,
    shortcode: 1,
  };

  function device_tabs__is_pro() {
    return !!window.wcpt_is_pro;
  }

  function device_tabs__column_preset_is_pro(preset) {
    return !!device_tabs__pro_column_element_types[preset.elementType];
  }

  function device_tabs__build_column_preset_item_html(preset) {
    var is_pro_preset = device_tabs__column_preset_is_pro(preset);
    var item_class = "wcpt-add-column-dropdown__item";
    var pro_badge_html = "";

    if (!device_tabs__is_pro() && is_pro_preset) {
      item_class += " wcpt-pro-lock wcpt-disabled";
      pro_badge_html = ' <span class="wcpt-pro-badge">PRO</span>';
    }

    return (
      '<span class="' +
      item_class +
      '" role="menuitem" data-action="' +
      device_tabs__escape_dropdown_text(preset.action) +
      '" data-search-label="' +
      device_tabs__escape_dropdown_text(preset.label.toLowerCase()) +
      '">' +
      '<span class="wcpt-add-column-dropdown__item-text">+ ' +
      device_tabs__escape_dropdown_text(preset.label) +
      pro_badge_html +
      "</span></span>"
    );
  }

  function device_tabs__escape_dropdown_text(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function device_tabs__build_attribute_columns_dropdown_item_html() {
    return (
      '<span class="wcpt-add-column-dropdown__item" role="menuitemcheckbox" aria-checked="false" data-action="automatic-attribute-columns" data-search-label="attribute columns">' +
      '<span class="wcpt-add-column-dropdown__item-text">+ Attribute columns</span>' +
      "</span>"
    );
  }

  function device_tabs__build_column_dropdown_html() {
    var html =
      '<div class="wcpt-add-column-dropdown__search">' +
      '<input type="text" class="wcpt-add-column-dropdown__search-input" placeholder="Search columns..." autocomplete="off" />' +
      "</div>" +
      '<div class="wcpt-add-column-dropdown__list">';

    device_tabs__column_presets.forEach(function (preset) {
      if (preset.action === "custom-field") {
        html += device_tabs__build_attribute_columns_dropdown_item_html();
      }
      html += device_tabs__build_column_preset_item_html(preset);
    });

    html += "</div>";
    return html;
  }

  function device_tabs__filter_column_dropdown($dropdown, query) {
    var val = (query || "").trim().toLowerCase();
    var $items = $dropdown.find(".wcpt-add-column-dropdown__item");

    if (!val) {
      $items.show();
      return;
    }

    $items.each(function () {
      var $item = $(this);
      var label =
        $item.attr("data-search-label") ||
        $item
          .find(".wcpt-add-column-dropdown__item-text")
          .text()
          .toLowerCase()
          .trim();
      $item.toggle(label.indexOf(val) !== -1);
    });
  }

  function device_tabs__reset_column_dropdown_search($dropdown) {
    var $search = $dropdown.find(".wcpt-add-column-dropdown__search-input");
    $search.val("");
    device_tabs__filter_column_dropdown($dropdown, "");
  }

  function device_tabs__build_heading_content(headingText) {
    if (!headingText) {
      return [dominator_ui.create_block_editor_row([])];
    }

    return [
      dominator_ui.create_block_editor_row([
        dominator_ui.create_element_from_seed("text", { text: headingText }),
      ]),
    ];
  }

  function device_tabs__build_cell_template(elementType) {
    return [
      dominator_ui.create_block_editor_row([
        dominator_ui.create_element_from_seed(elementType),
      ]),
    ];
  }

  function device_tabs__build_preset_column_settings(preset) {
    return {
      type: false,
      name: preset.columnName,
      heading: {
        content: device_tabs__build_heading_content(preset.headingText),
        style: {},
        sorting: $.extend(
          true,
          {},
          dominator_ui.initial_data.column_settings.heading.sorting,
        ),
        tooltip: $.extend(
          true,
          {},
          dominator_ui.initial_data.column_settings.heading.tooltip,
        ),
      },
      cell: {
        template: device_tabs__build_cell_template(preset.elementType),
        style: {},
      },
    };
  }

  function device_tabs__reset_column_settings_initial_data() {
    var cs = dominator_ui.initial_data.column_settings;
    cs.name = "";
    cs.type = false;
    cs.generator_settings = false;
    cs.heading = {
      content: null,
      style: {},
      sorting: {
        enabled: false,
        orderby: "title",
        meta_key: "",
        style: {},
      },
      tooltip: {
        enabled: false,
        label: [
          {
            style: {},
            condition: {},
            elements: [{ type: "icon", style: {}, name: "help-circle" }],
            type: "row",
          },
        ],
        content: "This content will appear when the tooltip label is hovered.",
        hover_permitted: true,
        trigger: "hover",
        style: {},
        condition: {},
      },
    };
    cs.cell = { template: null, style: {} };
  }

  function device_tabs__add_preset_column(preset, $addColumnButton) {
    var cs = dominator_ui.initial_data.column_settings;
    var presetData = device_tabs__build_preset_column_settings(preset);
    $.extend(true, cs, presetData);
    $addColumnButton.click();
    device_tabs__reset_column_settings_initial_data();
  }

  function device_tabs__get_column_preset_by_action(action) {
    for (var i = 0; i < device_tabs__column_presets.length; i++) {
      if (device_tabs__column_presets[i].action === action) {
        return device_tabs__column_presets[i];
      }
    }
    return null;
  }

  // -- init
  var $device_tabs = $(".wcpt-editor-tab-columns__device-tabs");
  if ($device_tabs.length) {
    // -- -- add buttons
    device_tabs__update_all_column_buttons($device_tabs);
    // -- -- set state
    device_tabs__set_state(
      {
        focus_mode: true,
        device: "laptop",
        column_index: 0,
      },
      $device_tabs,
    );
  }

  // -- get the $tabs container
  function device_tabs__get_container() {
    return $(".wcpt-editor-tab-columns__device-tabs");
  }

  // -- get the current tab state object
  function device_tabs__get_state($tabs) {
    var default_stats = {
      focus_mode: null,
      device: null,
      column_index: null,
    };
    return $tabs.data("wcpt_tab_state") || default_stats;
  }

  // -- toggle focus mode html classes
  function device_tabs__render_focus_mode_state(
    new_state,
    previous_state,
    $tabs,
  ) {
    // focus mode
    if (new_state.focus_mode) {
      device_tabs__editor_add_focus_mode_html_classes(
        new_state,
        previous_state,
        $tabs,
      );
      $(".wcpt-editor-columns-container").sortable("disable");

      // scroll mode
    } else {
      device_tabs__editor_remove_focus_mode_html_classes();
      $(".wcpt-editor-columns-container").sortable("enable");
    }

    // toggle the focus mode checkbox
    device_tabs__toggle_focus_mode_option(new_state, $tabs);
  }

  // -- add focus mode classes outside the tab, in rest of the editor
  function device_tabs__editor_add_focus_mode_html_classes(
    new_state,
    previous_state,
    $tabs,
  ) {
    // editor > main columns tab
    var $main_columns_tab = $(".wcpt-editor-tab-columns");
    $main_columns_tab.addClass("wcpt-editor-tab-columns--focus-mode");

    // editor > main columns tab > device containers
    var $target_device_container =
        device_tabs__get_device_column_settings_container(new_state.device),
      device_container_focus_html_class =
        "wcpt-editor-device-columns-container--focused";

    // clear stale focus class (indexes may shift after row insert/remove)
    $(".wcpt-editor-columns-container").removeClass(
      device_container_focus_html_class,
    );
    $target_device_container.addClass(device_container_focus_html_class);

    // editor > main columns tab > device containers > column settings
    var $target_column_settings = device_tabs__get_device_column_settings(
        new_state.column_index,
        new_state.device,
      ),
      column_focus_html_class = "wcpt-column-settings--focused";

    // clear stale focused column to avoid multiple columns being visible
    $(".wcpt-editor-columns-container > .wcpt-column-settings").removeClass(
      column_focus_html_class,
    );
    $target_column_settings.addClass(column_focus_html_class);

    // -- reveal animation
    var animation_html_class = "wcpt-column-settings--reveal-anim",
      skip_reveal = !!$tabs.data("wcpt-skip-column-reveal"),
      should_reveal =
        device_tabs__state_change_check(new_state, previous_state) ||
        !$target_column_settings.hasClass(animation_html_class);

    $tabs.data("wcpt-skip-column-reveal", false);

    if (skip_reveal) {
      // Keep the moved column visible immediately — no fade / slide in Tab mode.
      $target_column_settings.addClass(animation_html_class);
    } else if (should_reveal) {
      $target_column_settings.removeClass(animation_html_class);
      setTimeout(function () {
        $target_column_settings.addClass(animation_html_class);
      }, 1);
    }

    // Tab mode uses left / right labels for the same move controls.
    $main_columns_tab
      .find(".wcpt-column-settings [wcpt-move-up]")
      .attr("title", "Move left");
    $main_columns_tab
      .find(".wcpt-column-settings [wcpt-move-down]")
      .attr("title", "Move right");
  }

  // -- compare new and previous state to check if something change
  function device_tabs__state_change_check(new_state, previous_state) {
    if (
      new_state.device !== previous_state.device ||
      new_state.column_index !== previous_state.column_index ||
      new_state.focus_mode !== previous_state.focus_mode
    ) {
      return true;
    }
  }

  // -- sync the column view mode radios with the focus mode state
  function device_tabs__toggle_focus_mode_option(state, $tabs) {
    var mode = state.focus_mode ? "tabs" : "all";
    $('input[name="wcpt-column-view-mode"][value="' + mode + '"]').prop(
      "checked",
      true,
    );
  }

  // -- get this: editor > main columns tab > selected device containers
  function device_tabs__get_selected_device_column_settings_container($tabs) {
    var state = device_tabs__get_state($tabs);
    return device_tabs__get_device_column_settings_container(state.device);
  }

  // -- get this: editor > main columns tab > selected device containers > selected column settings
  function device_tabs__get_selected_device_column_settings($tabs) {
    var state = device_tabs__get_state($tabs);
    return device_tabs__get_device_column_settings(
      state.column_index,
      state.device,
    );
  }

  // -- switch $panel html classes to focus on new device
  function device_tabs__render_device_panel_state(
    new_state,
    prev_state,
    $tabs,
  ) {
    if (new_state.device !== prev_state.device) {
      // select correct tab and panel
      var $selected_device_panel = device_tabs__get_selected_panel($tabs),
        $target_device_panel = device_tabs__get_panel(new_state.device, $tabs),
        $selected_device_tab = device_tabs__get_selected_tab($tabs),
        $target_device_tab = device_tabs__get_tab(new_state.device, $tabs),
        selected_panel_html_class =
          "wcpt-editor-tab-columns__device-tabs__panels__item--selected",
        selected_tab_html_class =
          "wcpt-editor-tab-columns__device-tabs__triggers__item--selected";

      $selected_device_panel.removeClass(selected_panel_html_class);
      $target_device_panel.addClass(selected_panel_html_class);

      $selected_device_tab.removeClass(selected_tab_html_class);
      $target_device_tab.addClass(selected_tab_html_class);

      // button reveal animation
      device_tabs__column_buttons_reveal_animation(new_state.device, $tabs);
    }

    // maybe enable the down arrow on this panel
    device_tabs__maybe_enable_down_arrow(new_state, $tabs);
  }

  // -- manage scroll from set_state
  function device_tabs__manage_scroll(
    request_state,
    new_state,
    prev_state,
    $tabs,
  ) {
    // Skip scroll on initial state set
    if ($tabs.data("wcpt_initial_state_set") === undefined) {
      $tabs.data("wcpt_initial_state_set", true);
      return;
    }

    // focus mode
    if (new_state.focus_mode) {
      // scroll to editor top if mode switched to focus from scroll
      if (!prev_state.focus_mode) {
        device_tabs__instant_scroll_to_editor_top();
      }

      // scroll mode
    } else {
      if (request_state.column_index) {
        device_tabs__scroll_to_column_settings(
          new_state.column_index,
          new_state.device,
        );
      } else if (request_state.device) {
        device_tabs__scroll_to_device_container(new_state.device);
      }
    }
  }

  // -- scroll to device container
  function device_tabs__scroll_to_device_container(device) {
    var $device_column_container =
        device_tabs__get_device_column_settings_container(device),
      sticky_elms_height = device_tabs__get_sticky_offset(),
      scroll_top =
        $device_column_container.offset().top - sticky_elms_height - 20;

    $("html, body").stop().animate(
      {
        scrollTop: scroll_top,
      },
      300,
      "swing",
    );
  }

  function device_tabs__scroll_to_column_settings(column_index, device) {
    var $column_settings = device_tabs__get_device_column_settings(
      column_index,
      device,
    );

    var sticky_elms_height = device_tabs__get_sticky_offset(),
      scroll_top = $column_settings.offset().top - sticky_elms_height - 40;

    // animating in
    if ($column_settings.is(":hidden")) {
      var $animation_placeholder = $column_settings.prev(".wcpt-row-plc-hld");
      scroll_top += $animation_placeholder.offset().top;
    }

    $("html, body").stop().animate(
      {
        scrollTop: scroll_top,
      },
      300,
      "swing",
    );
  }

  // -- scroll to editor top
  function device_tabs__instant_scroll_to_editor_top() {
    var sticky_elms_height = $("#wpadminbar").outerHeight(),
      scroll_top = $(".wcpt-editor").offset().top - sticky_elms_height - 20;

    window.scrollTo(0, scroll_top);
  }

  // -- column buttons reveal animation
  function device_tabs__column_buttons_reveal_animation(device, $tabs) {
    var defer_anim = 0,
      $column_buttons = device_tabs__get_device_column_buttons(device, $tabs);

    $column_buttons
      .removeClass("wcpt-column-link--reveal-anim")
      .each(function () {
        var $this = $(this);
        setTimeout(function () {
          $this.addClass("wcpt-column-link--reveal-anim");
        }, defer_anim);
        defer_anim += 20;
      });
  }

  // -- condition panel for down arrow
  function device_tabs__maybe_enable_down_arrow(new_state, $tabs) {
    var $panel = device_tabs__get_panel(new_state.device, $tabs),
      device_column_names = device_tabs__get_device_column_names(
        new_state.device,
        $tabs,
      ),
      status = false;

    if (
      new_state.column_index !== null &&
      new_state.column_index < device_column_names.length
    ) {
      status = true;
    }

    $panel.toggleClass("wcpt-child-column-link-selected", status);
  }

  // -- get selected tab trigger button
  function device_tabs__get_selected_tab($tabs) {
    var state = device_tabs__get_state($tabs);

    return device_tabs__get_tab(state.device, $tabs);
  }

  // -- get tab based on device name
  function device_tabs__get_tab(device, $tabs) {
    return $(
      '.wcpt-editor-tab-columns__device-tabs__triggers__item[data-wcpt-device="' +
        device +
        '"]',
      $tabs,
    );
  }

  // -- switch to first column index if device switched
  function device_tabs__maybe_switch_to_first_column(new_state, prev_state) {
    if (
      new_state.device !== prev_state.device ||
      new_state.focus_mode !== prev_state.focus_mode
    ) {
      new_state.column_index = 0;
    }

    return new_state;
  }

  // -- switch html classes to focus on selected column index
  function device_tabs__render_column_buttons_state(
    new_state,
    prev_state,
    $tabs,
  ) {
    if (
      new_state.column_index == prev_state.column_index &&
      new_state.device == prev_state.device
    ) {
      return;
    }

    var $selected_column_button =
        device_tabs__get_selected_column_button($tabs),
      $target_column_button = device_tabs__get_column_button(
        new_state.column_index,
        new_state.device,
        $tabs,
      ),
      focused_html_class =
        "wcpt-editor-tab-columns__device-tabs__column-link--focused";

    $selected_column_button.removeClass(focused_html_class);
    $target_column_button.addClass(focused_html_class);
  }

  // -- get the currently selected column buttons
  function device_tabs__get_selected_column_button($tabs) {
    var state = device_tabs__get_state($tabs);

    return device_tabs__get_column_button(
      state.column_index,
      state.device,
      $tabs,
    );
  }

  // -- get sticky offset to accomodate admin bar and device tabs
  function device_tabs__get_sticky_offset() {
    return (
      $("#wpadminbar").outerHeight() +
      $(".wcpt-editor-tab-columns__device-tabs").outerHeight()
    );
  }

  // -- get editor > columns > column device container based on device
  function device_tabs__get_device_column_settings_container(device) {
    return $(
      '.wcpt-editor-columns-container[data-wcpt-device="' + device + '"]',
    );
  }

  // -- get editor > columns > column device container > column settings based on device and colum index
  function device_tabs__get_device_column_settings(column_index, device) {
    if (column_index === null) {
      return $();
    }

    var $device_container =
      device_tabs__get_device_column_settings_container(device);

    return $("> .wcpt-column-settings", $device_container).eq(column_index);
  }

  // -- update $tabs based on changes in editor > columns. Ev triggered by dom_ui controller 'columns'. This is the columns model tick
  $("body").on(
    "update.wcpt",
    ".wcpt-editor-tab-columns__device-tabs",
    function () {
      var $tabs = $(this),
        trigger = device_tabs__get_last_column_trigger_record($tabs);

      if (trigger) {
        // rebuild $tabs > $panels (all) > $column_buttons
        device_tabs__update_all_column_buttons($tabs);

        switch (trigger.action) {
          // removed a column
          case "remove":
            device_tabs__set_state({
              column_index: null,
            });

            break;

          // added a new column
          case "add":
            device_tabs__set_state({
              column_index: trigger.column_index,
              device: trigger.device,
            });
            break;

          // duplicated a column
          case "duplicate":
            device_tabs__set_state({
              column_index: parseFloat(trigger.column_index) + 1,
              device: trigger.device,
            });

            break;

          // moved a column left / right (or up / down)
          case "move":
            if ($(".wcpt-editor-tab-columns--focus-mode").length) {
              $tabs.data("wcpt-skip-column-reveal", true);
            }
            device_tabs__set_state({
              column_index: parseInt(trigger.column_index, 10),
              device: trigger.device,
            });

            break;
        }

        // clear for next tick
        device_tabs__clear_last_column_trigger_record();
      }
    },
  );

  // -- handlers on editor > columns > $column_settings to record trigger. We using this in next columns model tick
  // -- -- name change
  $("body").on(
    "keydown",
    'input[type="text"].wcpt-column-name-input',
    function () {
      // 'keydown' event helps us catch this update before it passes the tick cycle
      var $row = $(this).closest(".wcpt-column-settings"),
        column_index = $row.attr("wcpt-model-key-index"),
        device = $row
          .closest(".wcpt-editor-columns-container")
          .attr("data-wcpt-device");

      device_tabs__update_last_column_trigger_record({
        action: "false",
        column_index: column_index,
        device: device,
      });
    },
  );

  // -- -- remove
  $("body").on(
    "dom_ui_before_remove_row",
    ".wcpt-column-settings",
    function () {
      var $row = $(this);
      ((column_index = $row.attr("wcpt-model-key-index")),
        (device = $row
          .closest(".wcpt-editor-columns-container")
          .attr("data-wcpt-device")));

      device_tabs__update_last_column_trigger_record({
        action: "remove",
        column_index: column_index,
        device: device,
      });
    },
  );
  // -- -- copy
  $("body").on(
    "dom_ui_before_duplicate_row",
    ".wcpt-column-settings",
    function () {
      var $row = $(this);
      ((column_index = $row.attr("wcpt-model-key-index")),
        (device = $row
          .closest(".wcpt-editor-columns-container")
          .attr("data-wcpt-device")));

      device_tabs__update_last_column_trigger_record({
        action: "duplicate",
        column_index: column_index,
        device: device,
      });
    },
  );
  // -- -- add
  $("body").on(
    "dom_ui_before_add_row",
    ".wcpt-editor-columns-container",
    function (e, trigger_data) {
      var $container = $(this),
        fallback_index = $container.data("wcpt-data")
          ? $container.data("wcpt-data").length
          : $container.children('[wcpt-model-key="[]"]').length,
        column_index =
          trigger_data && typeof trigger_data.column_index !== "undefined"
            ? parseInt(trigger_data.column_index, 10)
            : fallback_index,
        device = $container.attr("data-wcpt-device");

      if (isNaN(column_index)) {
        column_index = fallback_index;
      }

      device_tabs__update_last_column_trigger_record({
        action: "add",
        column_index: column_index,
        device: device,
      });
    },
  );

  // -- -- sort from editor > columns (drag/drop only; move buttons have their own handlers)
  $("body").on(
    "sortupdate dom_ui_before_row_sortupdate dom_ui_before_row_sortreceive",
    ".wcpt-editor-columns-container",
    function () {
      // just want to update the column buttons
      device_tabs__update_last_column_trigger_record({
        action: false,
      });
    },
  );

  // -- -- move left / up
  $("body").on(
    "dom_ui_before_row_move_up",
    ".wcpt-column-settings",
    function () {
      var $row = $(this),
        column_index = parseInt($row.attr("wcpt-model-key-index"), 10),
        device = $row
          .closest(".wcpt-editor-columns-container")
          .attr("data-wcpt-device");

      if (isNaN(column_index)) {
        return;
      }

      device_tabs__update_last_column_trigger_record({
        action: "move",
        column_index: Math.max(0, column_index - 1),
        device: device,
      });
    },
  );

  // -- -- move right / down
  $("body").on(
    "dom_ui_before_row_move_down",
    ".wcpt-column-settings",
    function () {
      var $row = $(this),
        column_index = parseInt($row.attr("wcpt-model-key-index"), 10),
        device = $row
          .closest(".wcpt-editor-columns-container")
          .attr("data-wcpt-device");

      if (isNaN(column_index)) {
        return;
      }

      device_tabs__update_last_column_trigger_record({
        action: "move",
        column_index: column_index + 1,
        device: device,
      });
    },
  );

  // -- make a record of the last trigger action in editor > $column_settings
  function device_tabs__update_last_column_trigger_record(trigger) {
    var $tabs = device_tabs__get_container();

    $tabs.data("wcpt-tabs-last-column-trigger", trigger);
  }

  // -- get the last recorded trigger in editor > $column_settings
  function device_tabs__get_last_column_trigger_record(trigger) {
    var $tabs = device_tabs__get_container();

    return $tabs.data("wcpt-tabs-last-column-trigger");
  }

  // -- clear the last trigger record for editor > $column_settings
  function device_tabs__clear_last_column_trigger_record() {
    device_tabs__update_last_column_trigger_record(false);
  }

  // -- toggle display of the 'show all columns' buttons
  function device_tabs__toggle_show_all_columns_button($tabs) {
    // -- show all button
    var $show_all = $(".wcpt-editor-tab-columns__show-all-columns-wrapper"),
      columns_exist = device_tabs__columns_exist($tabs);

    $show_all.toggle(columns_exist);
  }

  // -- check if any columns exist across all devices
  function device_tabs__columns_exist($tabs) {
    var columns = $tabs.data("wcpt-columns"),
      columns_exist = false;

    $.each(columns, function (device, device_columns) {
      if (device_columns.length) {
        columns_exist = true;
      }
    });

    return columns_exist;
  }

  // -- return object with devices and their column names
  function device_tabs__get_column_names($tabs) {
    var columns = $tabs.data("wcpt-columns"),
      column_names = {};

    $.each(["laptop", "tablet", "phone"], function (index, device) {
      column_names[device] = [];
      $.each(columns[device], function (index, column) {
        column_names[device].push(column.name);
      });
    });

    return column_names;
  }

  // -- return array of column names for a device
  function device_tabs__get_device_column_names(device, $tabs) {
    var column_names = device_tabs__get_column_names($tabs);

    return column_names[device];
  }

  // -- return count of column names for a device
  function device_tabs__get_device_column_count(device, $tabs) {
    var column_names = device_tabs__get_column_names($tabs);

    return column_names[device].length;
  }

  // -- whether current device already has any attribute column generator
  function device_tabs__device_has_auto_attribute_column_generator(
    device,
    $tabs,
  ) {
    var columns = $tabs.data("wcpt-columns");
    if (!columns || !columns[device] || !columns[device].length) {
      return false;
    }

    return columns[device].some(function (column) {
      return !!(column && column.type === "attribute_column_generator");
    });
  }

  function device_tabs__update_auto_attribute_columns_menu_item_state(
    device,
    $tabs,
    $panel,
  ) {
    var $item = $panel.find(
      '.wcpt-add-column-dropdown__item[data-action="automatic-attribute-columns"]',
    );
    if (!$item.length) {
      return;
    }

    var used = device_tabs__device_has_auto_attribute_column_generator(
      device,
      $tabs,
    );
    $item.toggleClass("wcpt-add-column-dropdown__item--used", used);
    $item.attr("aria-checked", used ? "true" : "false");
  }

  // -- return object with previous column names
  function device_tabs__get_previous_column_names($tabs) {
    return $tabs.data("wcpt-previous-column-names");
  }

  // -- update the previous column names
  function device_tabs__update_previous_column_names_record($tabs) {
    var column_names = device_tabs__get_column_names($tabs);
    return $tabs.data("wcpt-previous-column-names", column_names);
  }

  // -- return the currently selected device panel
  function device_tabs__get_selected_panel($tabs) {
    var state = device_tabs__get_state($tabs);

    return device_tabs__get_panel(state.device, $tabs);
  }

  // -- return requested device panel
  function device_tabs__get_panel(device, $tabs) {
    return $tabs.find(
      '.wcpt-editor-tab-columns__device-tabs__panels__item[data-wcpt-device="' +
        device +
        '"]',
    );
  }

  // -- return the currently selected device
  function device_tabs__get_selected_device($tabs) {
    var $selected_device_panel = device_tabs__get_selected_panel($tabs);
    return $selected_device_panel.attr("data-wcpt-device");
  }

  // -- get column button for device
  function device_tabs__get_column_button(column_index, device, $tabs) {
    if (column_index !== null) {
      var $panel = device_tabs__get_panel(device, $tabs);
      return $panel.find(".wcpt-column-link").eq(column_index);
    }

    return $();
  }

  // -- get column button for device
  function device_tabs__get_device_column_buttons(device, $tabs) {
    var $panel = device_tabs__get_panel(device, $tabs);
    return $panel.find(".wcpt-column-link");
  }

  // -- refresh the column buttons in this device panel
  function device_tabs__update_all_column_buttons($tabs) {
    $.each(["laptop", "tablet", "phone"], function (index, device) {
      device_tabs__update_device_panel(device, $tabs);
    });

    // allow the 'show all columns' checkbox if columns exist
    device_tabs__toggle_show_all_columns_button($tabs);
  }

  // -- refresh the column buttons in this device panel
  function device_tabs__update_device_panel(device, $tabs) {
    device_tabs__rebuild_panel_column_buttons(device, $tabs);
    device_tabs__make_panel_column_buttons_sortable(device, $tabs);
  }

  // -- update the column buttons in a panel
  function device_tabs__rebuild_panel_column_buttons(device, $tabs) {
    var columns = $tabs.data("wcpt-columns"),
      $panel = device_tabs__get_panel(device, $tabs),
      state = device_tabs__get_state($tabs),
      selected_column_index = state.device === device ? state.column_index : -1;

    // clear out the column buttons in this panel
    $panel.empty();

    // rebuild its set of column buttons based on new data
    for (const [index, column] of Object.entries(columns[device])) {
      var name = column.name
          ? column.name
          : "Column # " + (parseInt(index) + 1),
        html_class =
          "wcpt-editor-tab-columns__device-tabs__column-link wcpt-column-link wcpt-column-link--reveal-anim";

      if (index == selected_column_index) {
        html_class +=
          " wcpt-editor-tab-columns__device-tabs__column-link--focused";
      }

      $panel.append(
        $(
          '<a href="#" data-wcpt-index="' +
            index +
            '" class="' +
            html_class +
            '" ><span class="wcpt-column-link__count">' +
            (parseInt(index) + 1) +
            "</span>" +
            name
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;") +
            "</a>",
        ),
      );
    }

    // also add the '+ add column' button
    $panel.append(
      $(
        `<div class="wcpt-add-column-wrapper wcpt-column-link--reveal-anim wcpt-add-column-wrapper-js">
          <a href="#" data-wcpt-index="add">
            <span>+ Add column</span>
          </a>
          <span class="wcpt-add-column-caret wcpt-add-column-caret-js" aria-label="More column options" aria-expanded="false" type="button">
            <svg width="10" height="6" viewBox="0 0 10 6" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M1 1L5 5L9 1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
          <div class="wcpt-add-column-dropdown wcpt-add-column-dropdown-js" role="menu">
            ${device_tabs__build_column_dropdown_html()}
          </div>
        </div>`,
      ),
    );

    // Select elements using classes instead of IDs
    const $addColumnWrapper = $panel.find(".wcpt-add-column-wrapper-js");
    const $caret = $addColumnWrapper.find(".wcpt-add-column-caret-js");
    const $dropdown = $addColumnWrapper.find(".wcpt-add-column-dropdown-js");
    const $addColumnButton = $addColumnWrapper.find("a[data-wcpt-index='add']");
    device_tabs__update_auto_attribute_columns_menu_item_state(
      device,
      $tabs,
      $panel,
    );

    // Toggle dropdown
    $caret.on("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      const isOpen = $dropdown.hasClass("wcpt-is-open");
      $dropdown.toggleClass("wcpt-is-open", !isOpen);
      $caret.toggleClass("wcpt-is-open", !isOpen);
      $caret.attr("aria-expanded", String(!isOpen));

      if (!isOpen) {
        setTimeout(function () {
          device_tabs__reset_column_dropdown_search($dropdown);
          $dropdown.find(".wcpt-add-column-dropdown__search-input").focus();
        }, 0);
      } else {
        device_tabs__reset_column_dropdown_search($dropdown);
      }
    });

    $dropdown.on(
      "input",
      ".wcpt-add-column-dropdown__search-input",
      function (e) {
        e.stopPropagation();
        device_tabs__filter_column_dropdown($dropdown, $(this).val());
      },
    );

    $dropdown.on(
      "click keydown",
      ".wcpt-add-column-dropdown__search-input",
      function (e) {
        e.stopPropagation();
      },
    );

    // Close on outside click
    $(document).on("click", function (e) {
      if (!$(e.target).closest(".wcpt-add-column-wrapper-js").length) {
        $dropdown.removeClass("wcpt-is-open");
        $caret.removeClass("wcpt-is-open");
        $caret.attr("aria-expanded", "false");
        device_tabs__reset_column_dropdown_search($dropdown);
      }
    });

    // Dropdown item clicks
    $dropdown.on("click", "[data-action]", function (e) {
      e.preventDefault();

      var $item = $(this);
      var action = $item.attr("data-action");

      if ($item.hasClass("wcpt-disabled")) {
        return;
      }

      $dropdown.removeClass("wcpt-is-open");
      $caret.removeClass("wcpt-is-open");
      $caret.attr("aria-expanded", "false");
      device_tabs__reset_column_dropdown_search($dropdown);

      if (action === "automatic-attribute-columns") {
        if ($item.hasClass("wcpt-add-column-dropdown__item--used")) {
          return;
        }

        // -- add automatic attribute columns and reset for next column creation
        dominator_ui.initial_data.column_settings["type"] =
          "attribute_column_generator";
        dominator_ui.initial_data.column_settings["name"] = "attribute columns";
        dominator_ui.initial_data.column_settings["generator_settings"] = {
          attribute_source: "auto",
          attribute_order: "custom",
          max_columns: 3,
          pre_selected_attribute_slugs: "",
          ordered_attribute_slugs: "",
          exclude_attributes: "",
          click_action: "",
          separator: " ⋅ ",
          empty_relabel: "",
          exclude_terms: "",
          heading_enabled: true,
          sort_by_column_heading_enabled: false,
          numerical_sorting_attributes: "",
        };

        // create column
        $addColumnButton.click();

        // reset for next column creation
        device_tabs__reset_column_settings_initial_data();

        // update menu state after column is added (async UI update)
        setTimeout(function () {
          device_tabs__update_auto_attribute_columns_menu_item_state(
            device,
            $tabs,
            $panel,
          );
        }, 0);
        return;
      }

      var preset = device_tabs__get_column_preset_by_action(action);
      if (preset) {
        device_tabs__add_preset_column(preset, $addColumnButton);
      }
    });
  }

  // -- make the column buttons sortable
  function device_tabs__make_panel_column_buttons_sortable(device, $tabs) {
    var $panel = device_tabs__get_panel(device, $tabs);

    $panel.sortable({
      containment: "parent",
      items: "> a:not([data-wcpt-index='add'])",
      start: function (e, ui) {
        ui.placeholder.height(ui.item.height());
        ui.placeholder.width(ui.item.width());
      },
      stop: function (event, ui) {
        // reorder the editor > device > column settings boxes based on new column button order
        var $column_buttons = device_tabs__get_device_column_buttons(
            device,
            $tabs,
          ),
          $device_section =
            device_tabs__get_device_column_settings_container(device),
          $device_section__add_new_button = $(
            "> .wcpt-button",
            $device_section,
          );

        $column_buttons.each(function () {
          var index = $(this).attr("data-wcpt-index"),
            $index_matching_row = $device_section.children(
              '[wcpt-model-key-index="' + index + '"]',
            );
          $index_matching_row.insertBefore($device_section__add_new_button);
        });

        // maintain selected column button index
        var state = device_tabs__get_state($tabs);
        if (state.focus_mode) {
          var $selected_button = $panel.children(
            ".wcpt-editor-tab-columns__device-tabs__column-link--focused",
          );
          if ($selected_button.length) {
            device_tabs__set_state({
              column_index: $selected_button.index(),
            });
          }
        }

        $device_section.trigger("sortupdate");
      },
    });
  }

  function device_tabs__focus_mode_is_on($tabs) {
    var state = device_tabs__get_state($tabs);
    return state.focus_mode;
  }

  function device_tabs__device_already_selected(device, $tabs) {
    var $device_panel = device_tabs__get_panel(device, $tabs),
      $selected_panel = device_tabs__get_selected_panel($tabs);

    return $device_panel.is($selected_panel);
  }

  // // column name input toggle
  // //-- open
  // $('body').on('click', '.wcpt-column-index', function(){
  //   var $this = $(this);
  //   $this
  //     .addClass('wcpt-column-index--input-on')
  //     .find('input').focus()
  //     .end().find('.wcpt-diw input').focus(); // diw workaround
  // })
  // //-- close
  // $('body').on('click', '.wcpt-close-column-name-input', function(e){
  //   var $this = $(this),
  //       $input = $this.prev('input');

  //   $input.val('').change();
  //   e.stopPropagation();
  // })

  // columns toggle
  //-- central buttons
  // $('body').on('click', '.wcpt-device-columns-toggle', function(e){
  //   var $this = $(this),
  //       $device_columns = $this.closest('.wcpt-editor-columns-container'),
  //       $columns = $device_columns.find('.wcpt-column-settings'),
  //       $heading = $('> .wcpt-editor-light-heading', $device_columns),
  //       offset = 50;

  //   if( $(e.target).closest('.wcpt-device-columns-toggle__expand').length ){
  //     $columns.addClass('wcpt-toggle-column-expand');

  //   }else if( $(e.target).closest('.wcpt-device-columns-toggle__contract').length ){
  //     $columns.removeClass('wcpt-toggle-column-expand');

  //   }

  //   $([document.documentElement, document.body]).animate({
  //     scrollTop: $device_columns.offset().top - offset
  //   }, 300, 'linear');

  //   e.preventDefault();
  // })
  //-- column buttons
  $("body").on(
    "click",
    ".wcpt-editor-row-expand, .wcpt-editor-row-contract",
    function (e) {
      var $this = $(this),
        $column = $this.closest(".wcpt-column-settings");

      if ($this.hasClass("wcpt-editor-row-expand")) {
        $column.addClass("wcpt-toggle-column-expand");
      } else {
        $column.removeClass("wcpt-toggle-column-expand");
      }

      e.preventDefault();
    },
  );

  // select2 init
  $(".wcpt-select-icon").each(function () {
    var $this = $(this);
    $this.select2({
      templateResult: function (icon) {
        if (!icon.id) {
          // no value selected; probably the placeholder/empty option
          return $(
            '<span><span class="wcpt-icon-name">' +
              icon.text +
              "</span></span>",
          );
        }
        var img =
            '<img class="wcpt-icon-rep" src="' +
            wcpt_icons_url +
            "/" +
            icon.id +
            '.svg">',
          $icon = $(
            "<span>" +
              img +
              '<span class="wcpt-icon-name">' +
              icon.text +
              "</span>" +
              "</span>",
          );
        return $icon;
      },
      templateSelection: function (icon) {
        if (!icon.id) {
          // no value selected; probably the placeholder/empty option
          return $(
            '<span><span class="wcpt-icon-name">' +
              icon.text +
              "</span></span>",
          );
        }
        var img =
            '<img class="wcpt-icon-rep" src="' +
            wcpt_icons_url +
            "/" +
            icon.id +
            '.svg">',
          $icon = $(
            "<span>" +
              img +
              '<span class="wcpt-icon-name">' +
              icon.text +
              "</span>" +
              "</span>",
          );
        return $icon;
      },
      dropdownParent: $this.parent(),
    });
  });

  // dev's little helper
  window.wcpt_duplicate_laptop_to_phone = function () {
    wcpt_duplicate_device("laptop", "phone");
  };

  window.wcpt_duplicate_laptop_to_tablet = function () {
    wcpt_duplicate_device("laptop", "tablet");
  };

  window.wcpt_duplicate_device = function (source, destination) {
    if (!source) {
      source = "laptop";
    }

    if (!destination) {
      destination = "phone";
    }

    $.each(data.columns[source], function (index, col) {
      data.columns[destination].push(
        dominator_ui.refresh_ids($.extend(true, {}, col)),
      );
    });

    $(".wcpt-editor-save-button").click();

    window.location.reload();
  };

  // more options
  $("body").on(
    "click",
    ".wcpt-editor-more-options__trigger__more",
    function (e) {
      $(this)
        .closest(".wcpt-editor-more-options")
        .addClass("wcpt-editor-more-options--expanded");
    },
  );

  $("body").on(
    "click",
    ".wcpt-editor-more-options__trigger__less",
    function (e) {
      $(this)
        .closest(".wcpt-editor-more-options")
        .removeClass("wcpt-editor-more-options--expanded");
    },
  );

  // table actions
  $("body").on(
    "click",
    ".wcpt-editor-top-table-actions .wcpt-toggle-tray > span",
    function (e) {
      var $this = $(this),
        action = $this.attr("data-wcpt-action"),
        unsaved_changes = wcpt_check_unsaved_changes();

      switch (action) {
        case "duplicate":
          var callback = function () {
            $(window).off("beforeunload");
            window.location.href = $this.attr("data-wcpt-url");
          };
          if (unsaved_changes) {
            confirm(
              "Auto save settings and duplicate this product table?",
              callback,
            );
          } else {
            callback();
          }
          break;
        case "export":
          var callback = function () {
            var table_id = data.id,
              nonce = $this.attr("data-wcpt-nonce"),
              $form = $("<form>", {
                method: "POST",
                enctype: "multipart/form-data",
              });

            $form.append(
              $("<input>", {
                type: "hidden",
                name: "wcpt_context",
                value: "tables",
              }),
            );

            $form.append(
              $("<input>", {
                type: "hidden",
                name: "wcpt_action",
                value: "export",
              }),
            );

            $form.append(
              $("<input>", {
                type: "hidden",
                name: "wcpt_export_id",
                value: table_id,
              }),
            );

            $form.append(
              $("<input>", {
                type: "hidden",
                name: "wcpt_import_export_nonce",
                value: nonce,
              }),
            );

            $("body").append($form);
            $form.submit();
            $form.remove();
          };

          if (unsaved_changes) {
            confirm(
              "Auto save settings and export this product table?",
              callback,
            );
          } else {
            callback();
          }
          break;
        case "trash":
          var callback = function () {
            $(window).off("beforeunload");
            window.location.href = $this.attr("data-wcpt-url");
          };
          confirm(
            "Are you sure you want to delete this product table?",
            callback,
          );
          break;
      }

      function confirm(message, callback) {
        if (window.confirm(message)) {
          callback();
        }
      }
    },
  );

  function wcpt_check_unsaved_changes() {
    if (
      window.wcpt_user_interacted &&
      window.wcpt_last_saved_data_json &&
      window.wcpt_comparable_settings_json() !==
        window.wcpt_last_saved_data_json
    ) {
      return true;
    }
    return false;
  }

  // leaving page
  $(window).on("beforeunload", function () {
    if (wcpt_check_unsaved_changes()) {
      return "You have unsaved changes. Are you sure you want to leave this page?";
    }
  });

  // settings

  //-- reset settings
  $("body").on("click", ".wcpt-reset-global-settings", function (e) {
    if (
      window.confirm(
        "Are you sure you want to reset the plugin's global settings? This will not delete your product tables. It will only reset global settings for the plugin.",
      )
    ) {
      var $this = $(this);
      $this.addClass("wcpt-resetting");
      return;
    }
    e.preventDefault();
  });

  //-- license activation
  $("body").on(
    "click",
    ".wcpt-activate-license, .wcpt-deactivate-license",
    function () {
      var $this = $(this),
        $buttons = $this.siblings().addBack(),
        action = "wcpt_manage_license",
        purpose = $this.attr("data-wcpt-purpose"),
        nonce = $this.attr("data-wcpt-nonce"),
        $container = $this.closest(".wcpt-license-container"),
        $status = $container.find(">.wcpt-license-key-status", $container),
        license_key = $container.find('[wcpt-model-key="key"]').val(),
        addon_slug = $container.attr("wcpt-addon-slug")
          ? $container.attr("wcpt-addon-slug")
          : "",
        addon_item_id = $container.attr("wcpt-addon-item-id")
          ? $container.attr("wcpt-addon-item-id")
          : "",
        $feedback = $container.find(".wcpt-license-feedback");

      if (!license_key || license_key.length != 32) {
        alert(
          "Please enter the valid 32 character license key received in your purchase email.",
        );
        return;
      }

      $.ajax({
        type: "POST",
        url: ajaxurl,

        beforeSend: function () {
          $(">span", $feedback).addClass("wcpt-hide");
          $container.addClass("wcpt-verifying-license");
          $buttons.prop("disabled", true);
        },

        data: {
          action: action,
          wcpt_nonce: nonce,
          wcpt_purpose: purpose,
          wcpt_key: license_key,
          wcpt_addon_slug: addon_slug,
          wcpt_addon_item_id: addon_item_id,
        },

        success: function (data) {
          $container.removeClass("wcpt-verifying-license");
          $buttons.prop("disabled", false);

          switch (data) {
            case "deactivated":
              $feedback
                .find(".wcpt-response-deactivated")
                .removeClass("wcpt-hide");
              $buttons
                .filter('[data-wcpt-purpose="deactivate"]')
                .prop("disabled", true);
              break;

            case "activated":
              $feedback
                .find(".wcpt-response-activated")
                .removeClass("wcpt-hide");
              $buttons
                .filter('[data-wcpt-purpose="activate"]')
                .prop("disabled", true);
              break;

            case "active_elsewhere":
              $feedback
                .find(".wcpt-response-active-elsewhere")
                .removeClass("wcpt-hide");
              break;

            case "invalid_key":
              $feedback
                .find(".wcpt-response-invalid-key")
                .removeClass("wcpt-hide");
              break;

            default: // invalid response
              $feedback
                .find(".wcpt-response-invalid-response")
                .removeClass("wcpt-hide");
          }

          if (data == "activated") {
            $status.val("active");
          } else {
            $status.val("inactive");
          }

          $status.trigger("change");
        },
      });
    },
  );

  //-- pre-open license activation
  if (window.location.hash && window.location.hash.substr(1) == "pro_license") {
    $('[wcpt-model-key="pro_license"]').addClass("wcpt-open");
  }

  // WCPT Lite - PRO feature arrangement

  // shortcode otions
  var $shortcode_ops = $(".wcpt-shortcode-info"),
    $pro_op_row = $("tr", $shortcode_ops).filter(function () {
      var $this = $(this);
      return $this.find(".wcpt-pro-badge").length;
    }),
    $pro_msg_row = $(
      '<tr><td colspan="2">Following are all <span class="wcpt-pro-badge">PRO</span> version options:</td></tr>',
    );

  if ($pro_op_row.length) {
    $("td", $pro_msg_row).css({
      "font-size": "22px",
      "font-weight": "bold",
      "text-transform": "capitalize",
      padding: "40px 10px",
    });

    $.merge($pro_msg_row, $pro_op_row).appendTo("tbody", $shortcode_ops);
  }

  // react app onChange
  // -- query v2
  $(document).on("wcptReactQueryAppUpdate", function (e) {
    wcpt.data.query_v2 = e.detail;
  });

  // -- navigation settings
  $(document).on("wcptReactNavigationAppUpdate", function (e) {
    wcpt.data.navigation_settings = e.detail;
  });

  // ready
  $(window).trigger("wcpt_controller_ready");
});

// style theme customizer
jQuery(function ($) {
  // Handle theme customization buttons
  $(
    '.wcpt-editor-customize-theme-button[data-wcpt-purpose="customize-theme"]',
  ).on("click", function () {
    var $this = $(this);
    var $select = $this.closest(".wcpt-editor-customize-theme").find("select");
    var url = $select.val();

    // Don't do anything if no URL selected
    if (!url) {
      alert("Please select a product table to preview the theme.");
      return;
    }

    // Build customizer URL
    var customizerUrl = window.location.origin + "/wp-admin/customize.php";
    customizerUrl += "?url=" + encodeURIComponent(url + "?customize_theme=1");
    customizerUrl += "&autofocus[panel]=wcpt_panel";

    window.location.href = customizerUrl;
  });

  // disabled customize theme button if no table url selected
  $("body").on("change", ".wcpt-editor-customize-theme select", function () {
    var $select = $(this);
    var $customize_button = $select
      .closest(".wcpt-editor-customize-theme")
      .find(
        '.wcpt-editor-customize-theme-button[data-wcpt-purpose="customize-theme"]',
      );
    if ($select.val()) {
      $customize_button.removeClass("wcpt-disabled");
    } else {
      $customize_button.addClass("wcpt-disabled");
    }
  });

  // theme reset
  $('.wcpt-editor-customize-theme-button[data-wcpt-purpose="reset-theme"]').on(
    "click",
    function (e) {
      e.preventDefault();
      var $this = $(this);
      var $icon = $this.find(".wcpt-resetting-icon");

      if (
        confirm(
          "Are you sure you want to clear all theme settings? This action cannot be undone.",
        )
      ) {
        // Show loading icon and hide original icon
        $icon.removeClass("wcpt-hide");
        $this.find(".wcpt-original-icon").addClass("wcpt-hide");
        $this.addClass("wcpt-resetting").prop("disabled", true);

        jQuery.ajax({
          url: ajaxurl,
          type: "POST",
          data: {
            action: "wcpt_reset_theme_settings",
            nonce: jQuery(this).data("wcpt-nonce"),
          },
          success: function (response) {
            // Hide loading icon and show original icon
            $icon.addClass("wcpt-hide");
            $this.find(".wcpt-original-icon").removeClass("wcpt-hide");
            $this.removeClass("wcpt-resetting").prop("disabled", false);

            if (!response.success) {
              alert(
                "Error clearing theme settings: " +
                  (response.data || "Unknown error"),
              );
            }
          },
          error: function (xhr, status, error) {
            // Hide loading icon and show original icon
            $icon.addClass("wcpt-hide");
            $this.find(".wcpt-original-icon").removeClass("wcpt-hide");
            $this.removeClass("wcpt-resetting").prop("disabled", false);

            console.error("Theme reset error:", { xhr, status, error });
            alert(
              "Error clearing theme settings. Please try again. If the problem persists, check the browser console for details.",
            );
          },
        });
      }
    },
  );

  // connect more column options app

  $(document).on("wcptReactMoreColumnOptionsAppUpdate", function (e) {
    wcpt.data.more_column_options = e.originalEvent.detail;
  });
});
