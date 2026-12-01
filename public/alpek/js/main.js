$(function() {
    var location = window.location.href;
    console.log(location);
    var cur_url = 'altek/' + location.split('/').pop();
    console.log(cur_url);

    $('.menu__list li').each(function() {
        var link = 'altek/' + $(this).find('a').attr('href');
        console.log(link);

        if (cur_url == link) {
            $(this).addClass('current');
        }
    });
});

