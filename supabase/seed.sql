-- Original Development Seed Data for Chess বাংলা
insert into public.lesson_categories (slug, title_bn, title_en, sort_order) values
  ('new_to_chess', 'একদম শুরু', 'New to Chess', 1),
  ('beginner', 'প্রাথমিক', 'Beginner', 2),
  ('intermediate', 'মধ্যম', 'Intermediate', 3),
  ('advanced', 'উন্নত', 'Advanced', 4)
on conflict (slug) do nothing;

insert into public.achievements (code, title_bn, title_en, description_bn, description_en, icon, xp_reward) values
  ('first_move', 'প্রথম চাল', 'First Move', 'Chess বাংলা বোর্ডে প্রথম বৈধ চাল দিয়েছেন।', 'Played your first legal move.', 'Flag', 15),
  ('first_win', 'প্রথম জয়', 'First Win', 'প্রথম ম্যাচ জিতেছেন।', 'Won your first completed game.', 'Trophy', 40),
  ('first_checkmate', 'প্রথম কিস্তিমাত', 'First Checkmate', 'কিস্তিমাতের মাধ্যমে খেলা জিতেছেন।', 'Won by checkmate.', 'Crown', 50),
  ('puzzle_starter', 'পাজল অভিযাত্রী', 'Puzzle Starter', 'প্রথম পাজল সমাধান করেছেন।', 'Solved your first puzzle.', 'Lightbulb', 25)
on conflict (code) do nothing;
