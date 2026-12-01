$(function() {

    $('.menu__btn').on('click', function() {
        //e.preventDefault;
        $(this).toggleClass('menu__btn-active');
        $('.menu ul').slideToggle();

    });

    $('a[href^="#"]').click(function(event) {
        var hash = $(this).attr('href');
        var target = hash && document.getElementById(hash.slice(1));
        if (!target) return;
        event.preventDefault();
        $('html, body').animate({
            scrollTop: $(target).offset().top
        }, 500);
        return false;
    });

    var today = new Date().toISOString().slice(0, 10);
    document.getElementById('davaToday').value = today;
    document.getElementById('davaToday2').value = today;

    var slider = document.getElementById("range");
    var rval = document.getElementById("rangevalue");
    rval.textContent = slider.value;
    slider.oninput = function() {
        rval.textContent = this.value;
    }

});
